// @vitest-environment node
import { globSync, readFileSync } from "node:fs";
import { cacheExchange } from "@urql/exchange-graphcache";
import {
  buildSchema,
  type DocumentNode,
  type GraphQLOutputType,
  getNamedType,
  isAbstractType,
  isEnumType,
  isListType,
  isNonNullType,
  isObjectType,
  isUnionType,
  parse,
  type SelectionSetNode,
  TypeInfo,
  visit,
  visitWithTypeInfo,
} from "graphql";
import { Client, fetchExchange } from "urql";
import { describe, expect, it, vi } from "vitest";
import { HighlightsPageDocument } from "@/presentation/highlights/highlights.generated";
import {
  CreateWaterRecordDocument,
  DeleteWaterRecordDocument,
  UpdateWaterRecordDocument,
  WaterRecordsPageDocument,
} from "@/presentation/water-records/waterRecords.generated";
import { cacheOptions } from "./cache";
import { type GraphqlDocument, toUrqlRequest } from "./request";

const schema = buildSchema(readFileSync("schema.graphql", "utf8"));
const objectTypes = Object.values(schema.getTypeMap()).filter(
  (type) => isObjectType(type) && !type.name.startsWith("__"),
);

describe("キャッシュの設定の書き忘れがない", () => {
  it("id を持たない型が、keys にすべてある", () => {
    const names = objectTypes
      .filter((type) => isObjectType(type) && !("id" in type.getFields()))
      .map((type) => type.name)
      // Query・Mutation は特別な型で、一覧の型は Graphcache が名前で見分ける
      .filter((name) => !/^(Query|Mutation|PageInfo)$/.test(name))
      .filter((name) => !/(Connection|Edge)$/.test(name));

    expect(Object.keys(cacheOptions.keys).sort()).toEqual(names.sort());
  });

  it("union・interface に入る型が、possibleTypes にすべてある", () => {
    const possibleTypes = Object.values(schema.getTypeMap())
      .filter((type) => isAbstractType(type))
      .map((type) => [
        type.name,
        schema.getPossibleTypes(type).map(({ name }) => name),
      ]);

    expect(cacheOptions.possibleTypes).toEqual(
      Object.fromEntries(possibleTypes),
    );
  });

  it("書き込みが、updates にすべてある", () => {
    expect(Object.keys(cacheOptions.updates.Mutation).sort()).toEqual(
      Object.keys(schema.getMutationType()?.getFields() ?? {}).sort(),
    );
  });

  // iOS アプリのキャッシュも、型と id ごとにまとめる
  it.each([
    ["画面", "src/**/*.graphql"],
    ["iOS アプリ", "packages/ios/graphql/**/*.graphql"],
  ])("%sのクエリが、id を持つ型では必ず id を読む", (_name, pattern) => {
    const files = globSync(pattern);
    expect(files.length).toBeGreaterThan(0);
    const document = parse(
      files.map((file) => readFileSync(file, "utf8")).join("\n"),
    );

    expect(selectionsWithoutId(document)).toEqual([]);
  });
});

/** `id` を持つ型なのに、`id` を（別名や条件を付けずに）読んでいない場所 */
function selectionsWithoutId(document: DocumentNode): string[] {
  const missing: string[] = [];
  const typeInfo = new TypeInfo(schema);
  const readsId = ({ selections }: SelectionSetNode): boolean =>
    selections.some((selection) => {
      if (selection.directives?.length) {
        return false;
      }
      if (selection.kind === "Field") {
        return selection.name.value === "id" && !selection.alias;
      }
      if (selection.kind === "InlineFragment") {
        return readsId(selection.selectionSet);
      }
      return document.definitions.some(
        (definition) =>
          definition.kind === "FragmentDefinition" &&
          definition.name.value === selection.name.value &&
          readsId(definition.selectionSet),
      );
    });
  visit(
    document,
    visitWithTypeInfo(typeInfo, {
      Field(node) {
        const type = getNamedType(typeInfo.getType());
        if (
          node.selectionSet &&
          isObjectType(type) &&
          "id" in type.getFields() &&
          !readsId(node.selectionSet)
        ) {
          missing.push(`${typeInfo.getParentType()?.name}.${node.name.value}`);
        }
      },
    }),
  );
  return missing;
}

/** 型に合う応答の値を作る。オブジェクトは、すべての項目と `__typename` を入れる */
function sampleOf(type: GraphQLOutputType): unknown {
  if (isNonNullType(type)) {
    return sampleOf(type.ofType);
  }
  if (isListType(type)) {
    return [sampleOf(type.ofType)];
  }
  if (isEnumType(type)) {
    return type.getValues()[0].name;
  }
  if (isObjectType(type)) {
    const fields = Object.values(type.getFields()).map((field) => [
      field.name,
      sampleOf(field.type),
    ]);
    return { __typename: type.name, ...Object.fromEntries(fields) };
  }
  return { Boolean: true, Int: 1, Float: 1 }[type.name] ?? "文字";
}

it("ハイライトのグラフは、似た項目を持つ種類があっても、どの種類も読める", async () => {
  const union = schema.getType("HighlightChart");
  const chartTypes = isUnionType(union) ? union.getTypes() : [];
  expect(chartTypes).toHaveLength(13);
  const cat = {
    __typename: "Cat",
    id: "cat-1",
    name: "ねこ",
    highlights: chartTypes.map((type) => ({
      __typename: "Highlight",
      kind: type.name,
      group: "HABIT",
      recordTypes: ["SHAMPOO"],
      text: "文",
      chart: sampleOf(type),
    })),
  };
  const client = new Client({
    url: "http://localhost/graphql",
    preferGetMethod: false,
    fetch: async () => Response.json({ data: { cat } }),
    exchanges: [cacheExchange(cacheOptions), fetchExchange],
  });

  const { query, variables } = toUrqlRequest(HighlightsPageDocument, {
    catId: "cat-1",
  });
  const { data } = await client.query(query, variables).toPromise();

  expect(data?.cat?.highlights).toHaveLength(chartTypes.length);
  // キャッシュは、クエリに書いていない `__typename` を除いて返す
  expect({ cat }).toMatchObject(data ?? {});
});

describe("ねこ・家を書き込むと", () => {
  /** ねこ一覧とねこ 1 匹をサーバーから読んだ状態にし、書き込んだ後にキャッシュから読めるものを返す */
  async function readAfter(mutation: string, data: object) {
    const fetchMock = vi.fn<typeof fetch>();
    const client = new Client({
      url: "http://localhost/graphql",
      preferGetMethod: false,
      fetch: fetchMock,
      exchanges: [cacheExchange(cacheOptions), fetchExchange],
    });
    const cat = (id: string) => ({ __typename: "Cat", id, name: id });
    const pages = {
      list: {
        query: "{ cats { id name } }",
        data: { cats: ["a", "b"].map(cat) },
      },
      one: { query: '{ cat(id: "a") { id name } }', data: { cat: cat("a") } },
    };
    for (const page of Object.values(pages)) {
      fetchMock.mockResolvedValueOnce(Response.json({ data: page.data }));
      await client
        .query(page.query, {}, { requestPolicy: "network-only" })
        .toPromise();
    }
    fetchMock.mockResolvedValueOnce(Response.json({ data }));
    const result = await client.mutation(mutation, {}).toPromise();
    expect(result.error).toBeUndefined();

    const read = async (page: { query: string }) =>
      (
        await client
          .query(page.query, {}, { requestPolicy: "cache-only" })
          .toPromise()
      ).data;
    return {
      names: (await read(pages.list))?.cats.map(
        ({ name }: { name: string }) => name,
      ),
      name: (await read(pages.one))?.cat?.name,
    };
  }

  it("一覧で読んだねこは、詳細を初めて開くときも読み直さずに出せる", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    const client = new Client({
      url: "http://localhost/graphql",
      preferGetMethod: false,
      fetch: fetchMock,
      exchanges: [cacheExchange(cacheOptions), fetchExchange],
    });
    fetchMock.mockResolvedValueOnce(
      Response.json({
        data: { cats: [{ __typename: "Cat", id: "a", name: "たま" }] },
      }),
    );
    await client.query("{ cats { id name } }", {}).toPromise();
    const read = async (query: string) =>
      (
        await client
          .query(query, {}, { requestPolicy: "cache-only" })
          .toPromise()
      ).data?.cat;

    expect(await read('{ cat(id: "a") { id name } }')).toMatchObject({
      name: "たま",
    });
    // 読んでいない項目・読んでいないねこは、サーバーから読む
    expect(await read('{ cat(id: "a") { id name breed } }')).toBeUndefined();
    expect(await read('{ cat(id: "b") { id name } }')).toBeUndefined();
  });

  it("登録では、一覧だけを読み直す", async () => {
    expect(
      await readAfter(
        'mutation { createCat(input: { householdId: "h", name: "c", sex: MALE }) { cat { id name } } }',
        {
          createCat: {
            __typename: "SaveCatPayload",
            cat: { __typename: "Cat", id: "c", name: "c" },
          },
        },
      ),
    ).toEqual({ names: undefined, name: "a" });
  });

  it("編集では、読んである一覧にも反映する", async () => {
    expect(
      await readAfter(
        'mutation { updateCat(id: "a", input: { name: "A" }) { cat { id name } } }',
        {
          updateCat: {
            __typename: "SaveCatPayload",
            cat: { __typename: "Cat", id: "a", name: "A" },
          },
        },
      ),
    ).toEqual({ names: ["A", "b"], name: "A" });
  });

  it("ごはん商品を保管庫に移すと、家の商品の一覧を読み直す", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    const client = new Client({
      url: "http://localhost/graphql",
      preferGetMethod: false,
      fetch: fetchMock,
      exchanges: [cacheExchange(cacheOptions), fetchExchange],
    });
    const query =
      '{ household(id: "h") { id foodProducts { id } archived: foodProducts(isArchived: true) { id } } }';
    fetchMock.mockResolvedValueOnce(
      Response.json({
        data: {
          household: {
            __typename: "Household",
            id: "h",
            foodProducts: [{ __typename: "FoodProduct", id: "p" }],
            archived: [],
          },
        },
      }),
    );
    await client.query(query, {}).toPromise();
    const read = async () =>
      (
        await client
          .query(query, {}, { requestPolicy: "cache-only" })
          .toPromise()
      ).data;
    expect(await read()).toBeTruthy();

    fetchMock.mockResolvedValueOnce(
      Response.json({
        data: {
          archiveFoodProduct: {
            __typename: "SaveFoodProductPayload",
            foodProduct: { __typename: "FoodProduct", id: "p" },
          },
        },
      }),
    );
    await client
      .mutation(
        'mutation { archiveFoodProduct(id: "p") { foodProduct { id } } }',
        {},
      )
      .toPromise();
    expect(await read()).toBeFalsy();
  });

  it("家から抜けると、読んだものをすべて読み直す", async () => {
    expect(
      await readAfter('mutation { leaveHousehold(id: "h") }', {
        leaveHousehold: "h",
      }),
    ).toEqual({ names: undefined, name: undefined });
  });

  it("削除では、そのねこを読んでいた画面をどれも読み直す", async () => {
    expect(
      await readAfter('mutation { deleteCat(id: "a") }', { deleteCat: "a" }),
    ).toEqual({ names: undefined, name: undefined });
  });
});

it("支出や通院を書き込むと、読んだことのある家・ねこの支出の一覧だけを読み直す", async () => {
  const expenses = {
    __typename: "ExpenseConnection",
    edges: [
      {
        __typename: "ExpenseEdge",
        node: { __typename: "Expense", id: "e", amountYen: 100 },
      },
    ],
  };
  const LIST =
    'expenses(from: "2026-12-01") { edges { node { id amountYen } } }';
  const pages = {
    names: {
      query: '{ cats { id name } household(id: "h") { id name } }',
      data: {
        cats: [{ __typename: "Cat", id: "a", name: "たま" }],
        household: { __typename: "Household", id: "h", name: "家" },
      },
    },
    household: {
      query: `{ household(id: "h") { id ${LIST} } }`,
      data: { household: { __typename: "Household", id: "h", expenses } },
    },
    cat: {
      query: `{ cat(id: "a") { id ${LIST} } }`,
      data: { cat: { __typename: "Cat", id: "a", expenses } },
    },
    householdOfCat: {
      query: `{ cat(id: "b") { id household { id ${LIST} } } }`,
      data: {
        cat: {
          __typename: "Cat",
          id: "b",
          household: { __typename: "Household", id: "h2", expenses },
        },
      },
    },
    catsOfHousehold: {
      query: `{ household(id: "h3") { id cats { id ${LIST} } } }`,
      data: {
        household: {
          __typename: "Household",
          id: "h3",
          cats: [{ __typename: "Cat", id: "c", expenses }],
        },
      },
    },
  };
  const { names, ...lists } = pages;
  const mutations = [
    {
      query:
        'mutation { updateExpense(id: "e", input: {}) { record { id amountYen } } }',
      data: {
        updateExpense: {
          __typename: "SaveExpensePayload",
          record: { __typename: "Expense", id: "e", amountYen: 200 },
        },
      },
    },
    {
      query: 'mutation { deleteHospitalVisit(catId: "a", id: "v") }',
      data: { deleteHospitalVisit: "v" },
    },
  ];

  for (const mutation of mutations) {
    const fetchMock = vi.fn<typeof fetch>();
    const client = new Client({
      url: "http://localhost/graphql",
      preferGetMethod: false,
      fetch: fetchMock,
      exchanges: [cacheExchange(cacheOptions), fetchExchange],
    });
    for (const { query, data } of Object.values(pages)) {
      fetchMock.mockResolvedValueOnce(Response.json({ data }));
      await client.query(query, {}).toPromise();
    }
    const isCached = async ({ query }: { query: string }) =>
      Boolean(
        (
          await client
            .query(query, {}, { requestPolicy: "cache-only" })
            .toPromise()
        ).data,
      );
    for (const list of Object.values(lists)) {
      expect(await isCached(list)).toBe(true);
    }

    fetchMock.mockResolvedValueOnce(Response.json({ data: mutation.data }));
    const { error } = await client.mutation(mutation.query, {}).toPromise();

    expect(error).toBeUndefined();
    expect(await isCached(names)).toBe(true);
    for (const list of Object.values(lists)) {
      expect(await isCached(list)).toBe(false);
    }
  }
});

it("記録や掃除対象を 1 件だけ読んでいた画面は、削除・編集の後に読み直す", async () => {
  const target = { __typename: "CleaningTarget", id: "t" };
  const cases = [
    {
      query: '{ poopRecord(catId: "c", id: "r") { id memo } }',
      data: { poopRecord: { __typename: "PoopRecord", id: "r", memo: "x" } },
      mutation: 'mutation { deletePoopRecord(catId: "c", id: "r") }',
      result: { deletePoopRecord: "r" },
    },
    {
      query: '{ cleaningRecord(catId: "c", id: "r") { id memo } }',
      data: {
        cleaningRecord: { __typename: "CleaningRecord", id: "r", memo: "x" },
      },
      mutation: 'mutation { deleteCleaningRecord(catId: "c", id: "r") }',
      result: { deleteCleaningRecord: "r" },
    },
    {
      // 掃除対象を削除すると、その記録も消える
      query: '{ cleaningRecord(catId: "c", id: "r") { id memo } }',
      data: {
        cleaningRecord: { __typename: "CleaningRecord", id: "r", memo: "x" },
      },
      mutation: 'mutation { deleteCleaningTarget(catId: "c", id: "t") }',
      result: { deleteCleaningTarget: "t" },
    },
    {
      // 応答で読まなくても、頻度から求める値を古いまま残さない
      query: '{ cleaningTarget(catId: "c", id: "t") { id nextDueDate } }',
      data: { cleaningTarget: { ...target, nextDueDate: "2026-12-24" } },
      mutation:
        'mutation { updateCleaningTarget(catId: "c", id: "t", input: {}) { record { id } } }',
      result: {
        updateCleaningTarget: {
          __typename: "SaveCleaningTargetPayload",
          record: target,
        },
      },
    },
  ];
  for (const { query, data, mutation, result } of cases) {
    const fetchMock = vi.fn<typeof fetch>();
    const client = new Client({
      url: "http://localhost/graphql",
      preferGetMethod: false,
      fetch: fetchMock,
      exchanges: [cacheExchange(cacheOptions), fetchExchange],
    });
    const readCache = () =>
      client.query(query, {}, { requestPolicy: "cache-only" }).toPromise();
    fetchMock.mockResolvedValueOnce(Response.json({ data }));
    await client.query(query, {}).toPromise();
    expect((await readCache()).data).toBeTruthy();

    fetchMock.mockResolvedValueOnce(Response.json({ data: result }));
    const { error } = await client.mutation(mutation, {}).toPromise();

    expect(error).toBeUndefined();
    expect((await readCache()).data).toBeFalsy();
  }
});

it("記録・ねこのプロフィールを書き込むと、そのねこのタイムラインを読み直す", async () => {
  const query = `{ cats {
    id
    timeline(from: "2026-12-01") { edges { node { id } } }
    timelineCalendar { date }
  } }`;
  const timelineOf = (id: string) => ({
    __typename: "Cat",
    id,
    timeline: { __typename: "TimelineEntryConnection", edges: [] },
    timelineCalendar: [],
  });
  const readTimeline = (id: string) =>
    `{ cat(id: "${id}") { id timeline(from: "2026-12-01") { edges { node { id } } } } }`;
  const names = Object.keys(cacheOptions.updates.Mutation).filter((name) =>
    /^(create|update|delete)(Brushing|Cleaning|Feeding|Memo|Poop|Shampoo|Vomit|Water|Weight)Record$|^(create|update|delete)(Expense|HospitalVisit|MedicationDose|Symptom)$|^createCleaningRecordNow$|^delete(CleaningTarget|Medication)$/.test(
      name,
    ),
  );
  expect(names).toHaveLength(3 * 13 + 3);

  for (const name of names) {
    const fetchMock = vi.fn<typeof fetch>();
    const client = new Client({
      url: "http://localhost/graphql",
      preferGetMethod: false,
      fetch: fetchMock,
      exchanges: [cacheExchange(cacheOptions), fetchExchange],
    });
    fetchMock.mockResolvedValueOnce(
      Response.json({ data: { cats: [timelineOf("a"), timelineOf("b")] } }),
    );
    await client.query(query, {}).toPromise();
    for (const id of ["a", "b"]) {
      fetchMock.mockResolvedValueOnce(
        Response.json({ data: { cat: timelineOf(id) } }),
      );
      await client
        .query(readTimeline(id), {}, { requestPolicy: "network-only" })
        .toPromise();
    }

    fetchMock.mockResolvedValueOnce(Response.json({ data: { [name]: "r" } }));
    const { error } = await client
      .mutation(`mutation { ${name}(catId: "a", id: "r") }`, {})
      .toPromise();

    expect(error).toBeUndefined();
    const isCached = async (id: string) =>
      Boolean(
        (
          await client
            .query(readTimeline(id), {}, { requestPolicy: "cache-only" })
            .toPromise()
        ).data,
      );
    expect([name, await isCached("a")]).toEqual([name, false]);
    // 支出は、関連するねこがわからないため、どのねこも読み直す
    const refreshesAll = /Expense|HospitalVisit/.test(name);
    expect([name, await isCached("b")]).toEqual([name, !refreshesAll]);
  }
});

it("ハイライトの条件に使うものを書き込むと、先頭だけを読んだものも含めて、ハイライトを読み直す", async () => {
  const names = Object.keys(cacheOptions.updates.Mutation);
  // 記録・掃除対象・服薬予定・通知の設定・プロフィールは、書き込んだねこだけ
  const ofCat = names.filter((name) =>
    /^(create|update|delete)(Brushing|Cleaning|Feeding|Memo|Poop|Shampoo|Vomit|Water|Weight)Record$|^(create|update|delete)(CleaningTarget|Medication|MedicationDose|Symptom)$|^(createCleaningRecordNow|archiveMedication|restoreMedication|updateCatNotificationSettings|updateCat|memorializeCat|restoreCatFromMemorial)$/.test(
      name,
    ),
  );
  expect(ofCat).toHaveLength(3 * 13 + 7);
  // どのねこが変わるか、書き込みの引数からわからないもの
  const ofHousehold = names.filter((name) =>
    /^(create|update|delete)(Expense|FeedingSchedule|HospitalVisit)$|^update(FoodProduct|MemoLabel)$|^removeHouseholdMember$/.test(
      name,
    ),
  );
  expect(ofHousehold).toHaveLength(3 * 3 + 3);

  const catOf = (id: string) => {
    const highlights = [{ __typename: "Highlight", text: "文" }];
    return { __typename: "Cat", id, highlights, first: highlights };
  };
  const readHighlights = (id: string, args = "") =>
    `{ cat(id: "${id}") { id highlights${args} { text } } }`;
  for (const name of [...ofCat, ...ofHousehold, "createFoodProduct"]) {
    const fetchMock = vi.fn<typeof fetch>();
    const client = new Client({
      url: "http://localhost/graphql",
      preferGetMethod: false,
      fetch: fetchMock,
      exchanges: [cacheExchange(cacheOptions), fetchExchange],
    });
    fetchMock.mockResolvedValueOnce(
      Response.json({ data: { cats: [catOf("a"), catOf("b")] } }),
    );
    await client
      .query(
        "{ cats { id highlights { text } first: highlights(first: 3) { text } } }",
        {},
      )
      .toPromise();
    fetchMock.mockResolvedValueOnce(Response.json({ data: { [name]: "r" } }));
    const { error } = await client
      .mutation(
        `mutation { ${name}(catId: "a", id: "a", householdId: "h", input: { householdId: "h" }) }`,
        {},
      )
      .toPromise();
    expect(error).toBeUndefined();

    const isCached = async (query: string) =>
      Boolean(
        (
          await client
            .query(query, {}, { requestPolicy: "cache-only" })
            .toPromise()
        ).data?.cat?.highlights,
      );
    const isUnrelated = name === "createFoodProduct";
    expect([
      name,
      await isCached(readHighlights("a")),
      await isCached(readHighlights("a", "(first: 3)")),
      await isCached(readHighlights("b")),
    ]).toEqual([name, isUnrelated, isUnrelated, !ofHousehold.includes(name)]);
  }
});

it("通知を操作したときと、通知が完了になる書き込みをしたとき、通知の一覧と未読の件数を読み直す", async () => {
  const list = "pendingNotifications { edges { node { id status } } }";
  const query = `{ viewer { id ${list} ofCat: pendingNotifications(catId: "a") { edges { node { id status } } } } }`;
  const unread = "{ viewer { id unreadNotificationCount } }";
  const name = "{ viewer { id name } }";
  const connection = {
    __typename: "PendingNotificationConnection",
    edges: [
      {
        __typename: "PendingNotificationEdge",
        node: { __typename: "Notification", id: "n", status: "PENDING" },
      },
    ],
  };
  const viewer = { __typename: "Viewer", id: "u" };
  const pages = {
    [query]: { ...viewer, pendingNotifications: connection, ofCat: connection },
    [unread]: { ...viewer, unreadNotificationCount: 1 },
    [name]: { ...viewer, name: "ユーザー" },
  };
  const names = [
    "markNotificationDone",
    "dismissNotification",
    "snoozeNotification",
    "memorializeCat",
    "deleteCat",
    "createCleaningRecord",
    "createCleaningRecordNow",
    "updateCleaningRecord",
    "deleteCleaningTarget",
    "createFeedingRecord",
    "updateFeedingRecord",
    "updateFeedingSchedule",
    "deleteFeedingSchedule",
    "updateSymptom",
    "deleteSymptom",
    "sendInquiryMessage",
    "closeInquiry",
  ];
  for (const mutation of [...names, "createPoopRecord"]) {
    const fetchMock = vi.fn<typeof fetch>();
    const client = new Client({
      url: "http://localhost/graphql",
      preferGetMethod: false,
      fetch: fetchMock,
      exchanges: [cacheExchange(cacheOptions), fetchExchange],
    });
    for (const [page, data] of Object.entries(pages)) {
      fetchMock.mockResolvedValueOnce(
        Response.json({ data: { viewer: data } }),
      );
      await client.query(page, {}).toPromise();
    }
    fetchMock.mockResolvedValueOnce(
      Response.json({ data: { [mutation]: "r" } }),
    );
    const { error } = await client
      .mutation(`mutation { ${mutation}(catId: "a", id: "r") }`, {})
      .toPromise();
    expect(error).toBeUndefined();

    const isCached = async (page: string) =>
      Boolean(
        (
          await client
            .query(page, {}, { requestPolicy: "cache-only" })
            .toPromise()
        ).data,
      );
    const isUnrelated = mutation === "createPoopRecord";
    expect([
      mutation,
      await isCached(query),
      await isCached(unread),
      await isCached(name),
    ]).toEqual([mutation, isUnrelated, isUnrelated, true]);
  }
});

it("ほかの端末をログアウトしたときだけ、端末の一覧を読み直す", async () => {
  const query = "{ viewer { id loginSessions { id } } }";
  for (const isCurrent of [false, true]) {
    const fetchMock = vi.fn<typeof fetch>();
    const client = new Client({
      url: "http://localhost/graphql",
      preferGetMethod: false,
      fetch: fetchMock,
      exchanges: [cacheExchange(cacheOptions), fetchExchange],
    });
    const viewer = {
      __typename: "Viewer",
      id: "u",
      loginSessions: [{ __typename: "LoginSession", id: "s" }],
    };
    fetchMock.mockResolvedValueOnce(Response.json({ data: { viewer } }));
    await client.query(query, {}).toPromise();
    const logoutSession = { __typename: "LogoutPayload", isCurrent };
    fetchMock.mockResolvedValueOnce(Response.json({ data: { logoutSession } }));
    await client
      .mutation('mutation { logoutSession(id: "s") { isCurrent } }', {})
      .toPromise();

    const { data } = await client
      .query(query, {}, { requestPolicy: "cache-only" })
      .toPromise();
    expect([isCurrent, Boolean(data)]).toEqual([isCurrent, isCurrent]);
  }
});

describe("飲水の記録を書き込むと", () => {
  /** 2 匹の猫の一覧（猫 1 は 2 ページ）を読んだ状態にし、書き込んだ後にキャッシュから読めるものを返す */
  async function readAfter<Data, Variables>(
    document: GraphqlDocument<Data, Variables>,
    variables: Variables,
    data: object,
  ) {
    const fetchMock = vi.fn<typeof fetch>();
    const client = new Client({
      url: "http://localhost/graphql",
      preferGetMethod: false,
      fetch: fetchMock,
      exchanges: [cacheExchange(cacheOptions), fetchExchange],
    });
    const pages = [
      { variables: { catId: "cat-1" }, ids: ["a", "b"] },
      { variables: { catId: "cat-1", after: "b" }, ids: ["c"] },
      { variables: { catId: "cat-2" }, ids: ["d"] },
    ];
    for (const page of pages) {
      fetchMock.mockResolvedValueOnce(
        Response.json({ data: listOf(page.variables.catId, page.ids) }),
      );
      const result = await client
        .executeQuery(toUrqlRequest(WaterRecordsPageDocument, page.variables))
        .toPromise();
      expect(result.error).toBeUndefined();
    }

    fetchMock.mockResolvedValueOnce(Response.json({ data }));
    const result = await client
      .executeMutation(toUrqlRequest(document, variables))
      .toPromise();
    expect(result.error).toBeUndefined();

    return Promise.all(
      pages.map(async (page) => {
        const { data } = await client
          .executeQuery(
            toUrqlRequest(WaterRecordsPageDocument, page.variables),
            { requestPolicy: "cache-only" },
          )
          .toPromise();
        return (
          data?.cat?.waterRecords.edges.map(({ node }) => node.id) ?? "読み直す"
        );
      }),
    );
  }

  const input = {
    occurredDate: "2026-12-24",
    occurredTime: "09:00",
    measurementMethod: "SCALE",
    suppliedAmountMl: 100,
  } as const;
  const saved = (id: string) => ({ __typename: "WaterRecord", id });

  it("追加・編集では、その猫の一覧だけをどのページも読み直す", async () => {
    expect(
      await readAfter(
        CreateWaterRecordDocument,
        { catId: "cat-1", input },
        { createWaterRecord: saved("new") },
      ),
    ).toEqual(["読み直す", "読み直す", ["d"]]);
    expect(
      await readAfter(
        UpdateWaterRecordDocument,
        { catId: "cat-1", id: "a", input },
        { updateWaterRecord: saved("a") },
      ),
    ).toEqual(["読み直す", "読み直す", ["d"]]);
  });

  it("削除では、読んである一覧から外す", async () => {
    expect(
      await readAfter(
        DeleteWaterRecordDocument,
        { catId: "cat-1", id: "a" },
        { deleteWaterRecord: "a" },
      ),
    ).toEqual([["b"], ["c"], ["d"]]);
  });
});

function listOf(catId: string, ids: string[]) {
  return {
    cat: {
      __typename: "Cat",
      id: catId,
      name: "たま",
      memorialDate: null,
      waterRecords: {
        __typename: "WaterRecordConnection",
        pageInfo: {
          __typename: "PageInfo",
          hasNextPage: false,
          hasPreviousPage: false,
          startCursor: null,
          endCursor: null,
        },
        edges: ids.map((id) => ({
          __typename: "WaterRecordEdge",
          node: {
            __typename: "WaterRecord",
            id,
            occurredDate: "2026-12-24",
            occurredTime: "09:00",
            measurementMethod: "SCALE",
            suppliedAmountMl: 100,
            remainingAmountMl: null,
            estimatedIntakeMl: null,
            hasSpill: false,
            wasWaterChanged: false,
            subjectiveAmount: null,
            memo: null,
            contributions: {
              __typename: "RecordContributions",
              contributors: [],
              history: [],
            },
          },
        })),
      },
    },
  };
}
