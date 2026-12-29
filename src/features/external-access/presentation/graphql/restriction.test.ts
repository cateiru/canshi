// @vitest-environment node
import {
  type GraphQLInputType,
  getNamedType,
  isEnumType,
  isInputObjectType,
  isLeafType,
  isListType,
  isNonNullType,
  isRequiredInputField,
} from "graphql";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  apiTokens,
  cats,
  expenseRecordCats,
  expenseRecords,
  feedingPresetItems,
  feedingPresets,
  feedingRecordItems,
  feedingRecords,
  feedingSchedules,
  foodProducts,
  hospitalVisits,
  mediaAssets,
  memoLabels,
  memoRecordLabels,
  memoRecords,
  poopRecords,
  recordChangeLogs,
  symptoms,
  type User,
  weightRecords,
} from "@/db/schema";
import { createTestDb, TEST_D1, type TestDb } from "@/db/testing/testDb";
import { listCatIdsByExpenseRecords } from "@/features/expenses/infrastructure/queries";
import { errorCodeOf } from "@/features/graphql/testing/executeGraphql";
import { insertHouseholds } from "@/features/graphql/testing/fixtures";
import {
  type AccessPermissions,
  HOUSEHOLD_OPERATIONS,
  type HouseholdOperation,
  PERMISSION_RECORD_TYPES,
  type PermissionRecordType,
} from "../../domain/permissionRules";
import {
  executeExternalGraphql,
  externalSchema,
  TEST_API_TOKEN_ID,
} from "../../testing/executeExternalGraphql";

vi.mock("@/db/client", () => import("@/db/testing/testDb"));

/*
 * house-1 に cat-1・cat-2・memorial がいて、cat-2 はどのトークンにも許可しない猫として使う
 * （house-2 の other は、別の人の猫）
 */
let db: TestDb;
let queries: string[];
let user: User;

const AT = new Date("2026-12-01T10:00:00Z");

beforeEach(async () => {
  ({ db, queries } = await createTestDb());
  ({ user } = await insertHouseholds(db));
  await db.insert(cats).values({
    id: "cat-2",
    name: "みけ",
    sex: "female",
    householdId: "house-1",
  });
  await db.insert(apiTokens).values({
    id: TEST_API_TOKEN_ID,
    userId: "user-1",
    name: "体重計",
    tokenHash: "hash",
  });
  queries.length = 0;
});

/** cat-1 を読めるトークンの範囲 */
function allow({
  read = [],
  write = [],
  operations = [],
  ...rest
}: {
  read?: readonly PermissionRecordType[];
  write?: readonly PermissionRecordType[];
  operations?: readonly HouseholdOperation[];
} & Partial<AccessPermissions> = {}): Partial<AccessPermissions> {
  return {
    readableHouseholdIds: ["house-1"],
    readableCatIds: ["cat-1", "memorial"],
    readableRecordTypes: {
      "cat-1": [...new Set([...read, ...write])],
      memorial: [...new Set([...read, ...write])],
    },
    writableRecordTypes: { "cat-1": [...write], memorial: [...write] },
    householdOperations: { "house-1": [...operations] },
    ...rest,
  };
}

const run = (
  permissions: Partial<AccessPermissions>,
  query: string,
  variables?: Record<string, unknown>,
) => executeExternalGraphql(user, permissions, query, variables);

const writes = () => queries.filter((sql) => !/^\s*(select|with)/i.test(sql));

/** 引数の型から、送れる値を作る。ID は、名前から選んだ実際にあるもの */
function sampleValue(type: GraphQLInputType, name: string): unknown {
  if (isNonNullType(type)) {
    return sampleValue(type.ofType, name);
  }
  if (isListType(type)) {
    return [sampleValue(type.ofType, name)];
  }
  if (isInputObjectType(type)) {
    return Object.fromEntries(
      Object.values(type.getFields())
        .filter(
          (field) => isRequiredInputField(field) || field.name === "catIds",
        )
        .map((field) => [field.name, sampleValue(field.type, field.name)]),
    );
  }
  if (isEnumType(type)) {
    return type.getValues()[0].name;
  }
  const samples: Record<string, unknown> = {
    LocalDate: "2026-12-01",
    LocalTime: "10:00",
    Int: 1,
    Float: 1,
    Boolean: true,
    String: "名前",
    ID:
      { catId: "cat-1", catIds: "cat-1", householdId: "house-1" }[name] ??
      "item",
  };
  return samples[getNamedType(type).name];
}

const mutations = Object.values(
  externalSchema.getMutationType()?.getFields() ?? {},
);

/** 書き込みを、作った値の引数で実行する */
function runMutation(
  permissions: Partial<AccessPermissions>,
  { name, args, type }: (typeof mutations)[number],
  overrides: Record<string, unknown> = {},
) {
  const variables = Object.fromEntries(
    args.map((arg) => [
      arg.name,
      overrides[arg.name] ??
        (arg.name === "id" && /^update(Cat|Household)$/.test(name)
          ? name === "updateCat"
            ? "cat-1"
            : "house-1"
          : sampleValue(arg.type, arg.name)),
    ]),
  );
  const declared = args.map((arg) => `$${arg.name}: ${arg.type}`).join(", ");
  const passed = args.map((arg) => `${arg.name}: $${arg.name}`).join(", ");
  const selection = isLeafType(getNamedType(type)) ? "" : "{ __typename }";
  return run(
    permissions,
    `mutation (${declared}) { ${name}(${passed}) ${selection} }`,
    variables,
  );
}

describe("何も許可していないトークン", () => {
  it("猫・家を 1 つも読めない", async () => {
    expect(
      await run({}, "{ viewer { id name } cats { id } households { id } }"),
    ).toEqual({
      data: {
        viewer: { id: "user-1", name: "ユーザー1" },
        cats: [],
        households: [],
      },
    });
  });

  it.each(mutations.map((field) => [field.name, field] as const))(
    "%s を、何も書き込まずに断る",
    async (_name, field) => {
      const result = await runMutation({}, field);
      expect(errorCodeOf(result)).toBe("NOT_FOUND");
      expect(writes()).toEqual([]);
    },
  );
});

describe("家・猫だけを許可したトークン", () => {
  it.each(mutations.map((field) => [field.name, field] as const))(
    "%s を、何も書き込まずに断る",
    async (_name, field) => {
      const result = await runMutation(allow(), field);
      expect(["FORBIDDEN", "NOT_FOUND"]).toContain(errorCodeOf(result));
      expect(writes()).toEqual([]);
    },
  );

  it("プロフィールは読めて、猫の記録・家の設定は、どの項目も断る", async () => {
    const open = [
      ...["id", "name", "household", "sex", "birthDate", "birthDatePrecision"],
      ...["breed", "adoptedAt", "neuterStatus", "coatColor", "memorialDate"],
      ...["profileImage", "timeline", "timelineCalendar"],
      ...["viewerRole", "cats"],
    ];
    for (const [parent, typeName] of [
      ['cat(id: "cat-1")', "Cat"],
      ['household(id: "house-1")', "Household"],
    ]) {
      const type = externalSchema.getType(typeName);
      const fields = Object.values(
        type && "getFields" in type ? type.getFields() : {},
      );
      expect(fields.length).toBeGreaterThan(5);
      for (const field of fields) {
        const selection = isLeafType(getNamedType(field.type))
          ? ""
          : "{ __typename }";
        const result = await run(
          allow(),
          `{ ${parent} { ${field.name} ${selection} } }`,
        );
        expect([field.name, errorCodeOf(result)]).toEqual([
          field.name,
          open.includes(field.name) ? undefined : "FORBIDDEN",
        ]);
      }
    }
  });

  it("許可していない操作の名前と、許可する方法を伝える", async () => {
    const record = await run(
      allow(),
      '{ cat(id: "cat-1") { poopRecords { totalCount } } }',
    );
    expect(record.errors?.[0].message).toBe(
      "このトークンには、このねこのうんちの記録の読み取りが許可されていません。許可してください",
    );
    const operation = await run(
      allow(),
      '{ household(id: "house-1") { members { name } } }',
    );
    expect(operation.errors?.[0].message).toBe(
      "このトークンには家「家1」での「家のメンバーの読み取り」が許可されていません。許可してください",
    );
  });

  it.each(["cat-2", "other", "ない猫"])(
    "許可していない猫・別の家の猫（%s）は、存在しない猫と区別しない",
    async (id) => {
      const all = allow({ write: PERMISSION_RECORD_TYPES });
      for (const query of [
        "query ($id: ID!) { cat(id: $id) { name } }",
        'query ($id: ID!) { poopRecord(catId: $id, id: "poop") { id } }',
      ]) {
        const result = await run(all, query, { id });
        expect(result.errors?.[0]).toMatchObject({
          message: "ねこが見つかりませんでした",
          extensions: { code: "NOT_FOUND" },
        });
      }
      const create = mutations.find(({ name }) => name === "createPoopRecord");
      const result = await runMutation(all, create as never, { catId: id });
      expect(errorCodeOf(result)).toBe("NOT_FOUND");
    },
  );

  it("家の猫の一覧に、許可していない猫を含めない", async () => {
    const { data } = await run(
      allow({ readableCatIds: ["cat-1"] }),
      "{ cats { id } households { id cats { id } } }",
    );
    expect(data).toEqual({
      cats: [{ id: "cat-1" }],
      households: [{ id: "house-1", cats: [{ id: "cat-1" }] }],
    });
  });

  it("家から外された後は、許可したままの猫・家も読めない", async () => {
    const result = await executeExternalGraphql(
      { ...user, id: "user-2" },
      allow({ read: PERMISSION_RECORD_TYPES }),
      '{ cats { id } households { id } cat(id: "cat-1") { id } }',
    );
    expect(result.data).toEqual({ cats: [], households: [], cat: null });
  });
});

describe("記録の読み取り", () => {
  beforeEach(async () => {
    await db
      .insert(poopRecords)
      .values([
        { id: "poop", catId: "cat-1", occurredAt: AT, consistency: "normal" },
      ]);
    await db.insert(weightRecords).values({
      id: "weight",
      catId: "cat-1",
      occurredAt: AT,
      inputMethod: "direct",
      catWeightKg: 4,
    });
    await db.insert(symptoms).values({
      id: "symptom",
      catId: "cat-1",
      onsetAt: AT,
      symptomType: "せき",
      status: "ongoing",
    });
    await db.insert(hospitalVisits).values({
      id: "visit",
      catId: "cat-1",
      visitedAt: AT,
      reason: "せき",
      symptomId: "symptom",
    });
  });

  it("許可した種類だけを読める", async () => {
    const permissions = allow({ read: ["poop"] });
    expect(
      await run(
        permissions,
        '{ cat(id: "cat-1") { poopRecords { totalCount edges { node { id } } } } poopRecord(catId: "cat-1", id: "poop") { id } }',
      ),
    ).toEqual({
      data: {
        cat: {
          poopRecords: { totalCount: 1, edges: [{ node: { id: "poop" } }] },
        },
        poopRecord: { id: "poop" },
      },
    });
    const denied = await run(
      permissions,
      '{ weightRecord(catId: "cat-1", id: "weight") { id } }',
    );
    expect(errorCodeOf(denied)).toBe("FORBIDDEN");
  });

  it("タイムラインは、許可した種類と記念日だけにし、件数・カレンダーにも出さない", async () => {
    await db.update(cats).set({ adoptedAt: "2026-11-01" });
    const read = (types = "") =>
      run(
        allow({ read: ["poop"] }),
        `{ cat(id: "cat-1") {
          timeline(to: "2026-12-31" ${types}) { totalCount edges { node { type } } }
          timelineCalendar(from: "2026-12-01", to: "2026-12-31" ${types}) { types }
        } }`,
      );

    expect((await read()).data.cat).toEqual({
      timeline: {
        totalCount: 2,
        edges: [{ node: { type: "POOP" } }, { node: { type: "ADOPTION" } }],
      },
      timelineCalendar: [{ types: ["POOP"] }],
    });
    expect((await read("types: [WEIGHT, HOSPITAL_VISIT]")).data.cat).toEqual({
      timeline: { totalCount: 0, edges: [] },
      timelineCalendar: [],
    });
  });

  it("記録に紐付いた別の種類の記録は、許可していなければ null にする", async () => {
    const query =
      '{ hospitalVisit(catId: "cat-1", id: "visit") { id symptom { id } expense { id } medications { id } } }';
    expect(await run(allow({ read: ["hospitalVisit"] }), query)).toEqual({
      data: {
        hospitalVisit: {
          id: "visit",
          symptom: null,
          expense: null,
          medications: [],
        },
      },
    });
    const { data } = await run(
      allow({ read: ["hospitalVisit", "symptom"] }),
      query,
    );
    expect(data.hospitalVisit.symptom).toEqual({ id: "symptom" });
  });

  it("ごはんの記録の商品は、商品を読めるときだけ返す（名前は記録の中身として返す）", async () => {
    await insertFood();
    await db.insert(feedingRecords).values({
      id: "feeding",
      catId: "cat-1",
      occurredAt: AT,
      mode: "strict",
    });
    await db.insert(feedingRecordItems).values({
      feedingRecordId: "feeding",
      foodProductId: "food",
      foodProductName: "カリカリ",
      givenAmountG: 10,
    } as never);
    const query = `{ cat(id: "cat-1") {
      recentFoodProducts { id }
      feedingRecords { edges { node { items { foodProductName foodProduct { id } } } } }
    } }`;
    const read = async (operations: HouseholdOperation[]) =>
      (await run(allow({ read: ["feeding"], operations }), query)).data.cat;

    expect(await read([])).toEqual({
      recentFoodProducts: [],
      feedingRecords: {
        edges: [
          {
            node: {
              items: [{ foodProductName: "カリカリ", foodProduct: null }],
            },
          },
        ],
      },
    });
    expect(await read(["foodProduct:read"])).toMatchObject({
      recentFoodProducts: [{ id: "food" }],
      feedingRecords: {
        edges: [{ node: { items: [{ foodProduct: { id: "food" } }] } }],
      },
    });
  });
});

const insertFood = () =>
  db.insert(foodProducts).values({
    id: "food",
    householdId: "house-1",
    name: "カリカリ",
    kcalPer100g: 350,
    packageAmountG: 500,
    nutritionType: "complete",
    textureType: "dry",
  } as never);

describe("記録の書き込み", () => {
  const CREATE_POOP = `mutation ($catId: ID!, $input: CreatePoopRecordInput!) {
    createPoopRecord(catId: $catId, input: $input) { record { id contributions { contributors { kind userName tokenName } } } }
  }`;
  const POOP = {
    occurredDate: "2026-12-01",
    occurredTime: "10:00",
    consistency: "NORMAL",
    hasBlood: false,
    hasForeignObject: false,
  };

  it("操作した人として、トークンを残す", async () => {
    const { data } = await run(allow({ write: ["poop"] }), CREATE_POOP, {
      catId: "cat-1",
      input: POOP,
    });
    expect(data.createPoopRecord.record.contributions.contributors).toEqual([
      { kind: "API", userName: "ユーザー1", tokenName: "体重計" },
    ]);
    expect(await db.select().from(recordChangeLogs)).toMatchObject([
      { userId: "user-1", apiTokenId: TEST_API_TOKEN_ID },
    ]);
  });

  it("読み取りだけを許可した種類と、メモリーへ移した猫には書き込めない", async () => {
    const readOnly = await run(allow({ read: ["poop"] }), CREATE_POOP, {
      catId: "cat-1",
      input: POOP,
    });
    expect(readOnly.errors?.[0].message).toContain("うんちの記録の書き込み");
    const memorial = await run(allow({ write: ["poop"] }), CREATE_POOP, {
      catId: "memorial",
      input: POOP,
    });
    expect(errorCodeOf(memorial)).toBe("FORBIDDEN");
    expect(await db.select().from(poopRecords)).toEqual([]);
  });

  it("もう付いている写真を外す編集は断り、足す編集は受け付ける", async () => {
    await db.insert(poopRecords).values({
      id: "poop",
      catId: "cat-1",
      occurredAt: AT,
      consistency: "normal",
    });
    const asset = (id: string, recordType: string, recordId: string) => ({
      ...{ id, recordType, recordId, objectKey: id },
      uploadedByUserId: "user-1",
      mimeType: "image/webp",
      sizeBytes: 1,
    });
    await db
      .insert(mediaAssets)
      .values([
        asset("old", "poop_record", "poop"),
        asset("new", "pending", "new"),
      ]);
    const update = (mediaAssetIds: string[] | null) =>
      run(
        allow({ write: ["poop"] }),
        `mutation ($ids: [ID!]) {
          updatePoopRecord(catId: "cat-1", id: "poop", input: { mediaAssetIds: $ids }) {
            mediaError { message } record { media { id } }
          }
        }`,
        { ids: mediaAssetIds },
      );
    for (const ids of [["new"], [], null]) {
      const result = await update(ids);
      expect(result.errors?.[0].extensions).toMatchObject({
        code: "BAD_USER_INPUT",
        fieldErrors: {
          mediaAssetIds: [expect.stringContaining("削除できません")],
        },
      });
    }
    expect(await update(["old"])).toEqual({
      data: {
        updatePoopRecord: {
          mediaError: null,
          record: { media: [{ id: "old" }] },
        },
      },
    });
  });

  it("メモに新しいラベルを付けるには、ラベルの追加の許可も要る", async () => {
    await db
      .insert(memoLabels)
      .values({ id: "label", householdId: "house-1", name: "病院" });
    const create = (label: object, operations: HouseholdOperation[] = []) =>
      run(
        allow({ write: ["memo"], operations }),
        `mutation ($label: MemoRecordLabelInput!) {
          createMemoRecord(catId: "cat-1", input: { content: "メモ", labels: [$label] }) {
            record { labels { name memoCount } }
          }
        }`,
        { label },
      );

    const denied = await create({ name: "新しい" });
    expect(errorCodeOf(denied)).toBe("FORBIDDEN");
    expect(await db.select().from(memoRecords)).toEqual([]);

    for (const label of [{ name: "病院" }, { id: "label", name: "古い名前" }]) {
      const { data } = await create(label);
      expect(data.createMemoRecord.record.labels).toEqual([
        // 数は家のすべての猫の分なので、ラベルの読み取りを許可していなければ返さない
        { name: "病院", memoCount: null },
      ]);
    }
    const { data } = await create({ name: "新しい" }, ["memoLabel:create"]);
    expect(data.createMemoRecord.record.labels[0].name).toBe("新しい");
  });
});

describe("支出", () => {
  beforeEach(async () => {
    await db.insert(cats).values({
      id: "cat-3",
      name: "とら",
      sex: "male",
      householdId: "house-1",
    });
    const expense = (id: string) => ({
      id,
      householdId: "house-1",
      spentAt: new Date("2026-12-01T00:00:00Z"),
      amountYen: 1000,
      category: "food" as const,
    });
    await db
      .insert(expenseRecords)
      .values([expense("shared"), expense("hidden"), expense("house")]);
    await db.insert(expenseRecordCats).values([
      { expenseRecordId: "shared", catId: "cat-1" },
      { expenseRecordId: "shared", catId: "cat-2" },
      { expenseRecordId: "hidden", catId: "cat-2" },
    ]);
  });

  /** cat-1・cat-3 の支出を書き込めて、cat-2 は読み取りも許可していない */
  const permissions = {
    readableHouseholdIds: ["house-1"],
    readableCatIds: ["cat-1", "cat-3"],
    readableRecordTypes: { "cat-1": ["expense"], "cat-3": ["expense"] },
    writableRecordTypes: { "cat-1": ["expense"], "cat-3": ["expense"] },
  } satisfies Partial<AccessPermissions>;

  const catIdsOf = async (id: string) =>
    (await listCatIdsByExpenseRecords([id], TEST_D1)).get(id)?.sort();

  const update = (input: object, id = "shared") =>
    run(
      permissions,
      `mutation ($id: ID!, $input: UpdateExpenseInput!) {
        updateExpense(id: $id, input: $input) { record { amountYen cats { id } } }
      }`,
      { id, input },
    );

  it("読める猫が関連している支出だけを読め、読めない猫は出さない", async () => {
    const { data } = await run(
      permissions,
      '{ cat(id: "cat-1") { expenses { edges { node { id cats { id } } } } } expense(id: "shared") { cats { id } } }',
    );
    expect(data).toEqual({
      cat: {
        expenses: {
          edges: [{ node: { id: "shared", cats: [{ id: "cat-1" }] } }],
        },
      },
      expense: { cats: [{ id: "cat-1" }] },
    });
    for (const id of ["hidden", "house", "ない支出"]) {
      const result = await run(
        permissions,
        "query ($id: ID!) { expense(id: $id) { id } }",
        { id },
      );
      expect(result.errors?.[0]).toMatchObject({
        message: "支出記録が見つかりませんでした",
        extensions: { code: "NOT_FOUND" },
      });
      expect(errorCodeOf(await update({ amountYen: 1 }, id))).toBe("NOT_FOUND");
    }
  });

  it("追加では、書き込める猫を 1 匹以上指定させる", async () => {
    const create = (catIds?: string[]) =>
      run(
        permissions,
        `mutation ($catIds: [ID!]) {
          createExpense(input: { householdId: "house-1", spentDate: "2026-12-01", amountYen: 500, category: FOOD, catIds: $catIds }) {
            record { cats { id } }
          }
        }`,
        { catIds },
      );
    expect(errorCodeOf(await create())).toBe("BAD_USER_INPUT");
    expect(errorCodeOf(await create([]))).toBe("BAD_USER_INPUT");
    expect(errorCodeOf(await create(["cat-1", "cat-2"]))).toBe("NOT_FOUND");
    expect((await create(["cat-1"])).data.createExpense.record.cats).toEqual([
      { id: "cat-1" },
    ]);
  });

  it("関連する猫を変えても、読めない猫の紐付けを残す", async () => {
    expect(await update({ amountYen: 2000 })).toEqual({
      data: {
        updateExpense: { record: { amountYen: 2000, cats: [{ id: "cat-1" }] } },
      },
    });
    expect(await catIdsOf("shared")).toEqual(["cat-1", "cat-2"]);

    expect((await update({ catIds: ["cat-3"] })).errors).toBeUndefined();
    expect(await catIdsOf("shared")).toEqual(["cat-2", "cat-3"]);

    for (const catIds of [[], null]) {
      expect(errorCodeOf(await update({ catIds }))).toBe("BAD_USER_INPUT");
    }
    expect(errorCodeOf(await update({ catIds: ["cat-3", "cat-2"] }))).toBe(
      "NOT_FOUND",
    );
    expect(await catIdsOf("shared")).toEqual(["cat-2", "cat-3"]);
  });
});

describe("家ごとの操作", () => {
  beforeEach(async () => {
    await insertFood();
    await db.insert(feedingPresets).values({
      id: "preset",
      householdId: "house-1",
      name: "朝ごはん",
      mode: "strict",
    });
    await db.insert(feedingPresetItems).values({
      presetId: "preset",
      foodProductId: "food",
      givenAmountG: 30,
    });
    await db
      .insert(feedingSchedules)
      .values({ id: "schedule", householdId: "house-1", time: "07:00" });
    await db
      .insert(memoLabels)
      .values({ id: "label", householdId: "house-1", name: "病院" });
    await db.insert(memoRecords).values({
      id: "memo",
      catId: "cat-2",
      content: "許可していない猫のメモ",
    });
    await db
      .insert(memoRecordLabels)
      .values({ memoRecordId: "memo", memoLabelId: "label" });
  });

  const READ = `{ household(id: "house-1") {
    foodProducts { id } feedingPresets { id } feedingSchedules { id } memoLabels { id memoCount }
  } }`;

  it("許可した操作だけを行える", async () => {
    const result = await run(allow({ operations: HOUSEHOLD_OPERATIONS }), READ);
    expect(result).toEqual({
      data: {
        household: {
          foodProducts: [{ id: "food" }],
          feedingPresets: [{ id: "preset" }],
          feedingSchedules: [{ id: "schedule" }],
          memoLabels: [{ id: "label", memoCount: 1 }],
        },
      },
    });
  });

  it.each([
    [
      "foodProduct",
      'updateFoodProduct(id: "food", input: { name: "新しい名前" }) { item: foodProduct { name } }',
    ],
    [
      "feedingPreset",
      'updateFeedingPreset(id: "preset", input: { name: "新しい名前" }) { item: feedingPreset { name } }',
    ],
    [
      "memoLabel",
      'updateMemoLabel(id: "label", input: { name: "新しい名前" }) { item: memoLabel { name } }',
    ],
  ] as const)(
    "%s は、編集だけを許可していれば保存でき、中身は返さない",
    async (item, mutation) => {
      const update = async (operations: HouseholdOperation[]) =>
        Object.values(
          (await run(allow({ operations }), `mutation { ${mutation} }`)).data,
        );
      expect(await update([`${item}:update`])).toEqual([{ item: null }]);
      expect(await update([`${item}:update`, `${item}:read`])).toEqual([
        { item: { name: "新しい名前" } },
      ]);
    },
  );

  it("ラベルの件数は、どこから読んでも、ラベルの読み取りを許可していれば返す", async () => {
    await db
      .insert(memoRecords)
      .values({ id: "mine", catId: "cat-1", content: "メモ" });
    await db
      .insert(memoRecordLabels)
      .values({ memoRecordId: "mine", memoLabelId: "label" });
    const read = async (operations: HouseholdOperation[]) =>
      (
        await run(
          allow({ read: ["memo"], operations }),
          `{
            cat(id: "cat-1") { usedMemoLabels { memoCount } }
            memoRecord(catId: "cat-1", id: "mine") { labels { memoCount } }
          }`,
        )
      ).data;

    const labels = (memoCount: number | null) => ({
      cat: { usedMemoLabels: [{ memoCount }] },
      memoRecord: { labels: [{ memoCount }] },
    });
    expect(await read(["memoLabel:read"])).toEqual(labels(2));
    expect(await read([])).toEqual(labels(null));
  });

  it("追加したものは、読み取りを許可していなくても返す", async () => {
    const { data, errors } = await run(
      allow({
        operations: [
          "memoLabel:create",
          "feedingSchedule:create",
          "cat:create",
        ],
      }),
      `mutation {
        createMemoLabel(input: { householdId: "house-1", name: "くすり" }) { memoLabel { name memoCount } }
        createFeedingSchedule(input: { householdId: "house-1", time: "18:00" }) { feedingSchedule { time } }
        createCat(input: { householdId: "house-1", name: "ちび", sex: MALE }) { cat { name household { id } } }
      }`,
    );
    expect(errors).toBeUndefined();
    expect(data).toEqual({
      createMemoLabel: { memoLabel: { name: "くすり", memoCount: 0 } },
      createFeedingSchedule: { feedingSchedule: { time: "18:00" } },
      createCat: { cat: { name: "ちび", household: { id: "house-1" } } },
    });
  });

  it("追加した猫の記録は、許可し直すまで読めない", async () => {
    const result = await run(
      allow({ read: ["poop"], operations: ["cat:create"] }),
      `mutation { createCat(input: { householdId: "house-1", name: "ちび", sex: MALE }) {
        cat { poopRecords { totalCount } }
      } }`,
    );
    expect(errorCodeOf(result)).toBe("FORBIDDEN");
  });

  it("別の家のものと、許可していない家のものは、存在しないものと区別しない", async () => {
    await db.insert(memoLabels).values({
      id: "other-label",
      householdId: "house-2",
      name: "ほか",
    });
    const all = allow({ operations: HOUSEHOLD_OPERATIONS });
    const cases: [Partial<AccessPermissions>, string][] = [
      [all, "other-label"],
      [all, "ないラベル"],
      [{ ...all, readableHouseholdIds: [] }, "label"],
    ];
    for (const [permissions, id] of cases) {
      const result = await run(
        permissions,
        "mutation ($id: ID!) { deleteMemoLabel(id: $id) }",
        { id },
      );
      expect(result.errors?.[0]).toMatchObject({
        message: "ラベルが見つかりませんでした",
        extensions: { code: "NOT_FOUND" },
      });
    }
  });

  it("通知の設定の掃除対象は、掃除を読めるときだけ返す", async () => {
    const query =
      '{ cat(id: "cat-1") { notificationSettings { cleaningTargets { enabled } } } }';
    const { data } = await run(
      allow({ operations: ["catNotification:read"] }),
      query,
    );
    expect(data.cat.notificationSettings.cleaningTargets).toEqual([]);
  });

  it("共通のごはん商品は、許可していて、管理者のときだけ読める", async () => {
    const query = "{ searchCatalogFoodProducts { items { id } } }";
    const allowed = { catalogOperations: ["catalogFoodProduct:read"] as const };
    expect(errorCodeOf(await run(allowed as never, query))).toBe("FORBIDDEN");
    user = { ...user, role: "admin" };
    expect(errorCodeOf(await run({}, query))).toBe("FORBIDDEN");
    expect((await run(allowed as never, query)).data).toEqual({
      searchCatalogFoodProducts: { items: [] },
    });
  });
});
