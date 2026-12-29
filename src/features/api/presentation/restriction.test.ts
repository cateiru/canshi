// @vitest-environment node
import { sql } from "drizzle-orm";
import {
  type GraphQLField,
  type GraphQLInputType,
  getNamedType,
  isEnumType,
  isInputObjectType,
  isLeafType,
  isListType,
  isNonNullType,
  isObjectType,
  isRequiredInputField,
} from "graphql";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  apiTokens,
  expenseRecords,
  feedingPresets,
  feedingSchedules,
  foodProducts,
  memoLabels,
  recordChangeLogs,
  type User,
  weightRecords,
} from "@/db/schema";
import { createTestDb, type TestDb } from "@/db/testing/testDb";
import { createGraphqlSchema } from "@/features/graphql/presentation/schema";
import {
  errorCodeOf,
  executeGraphql,
} from "@/features/graphql/testing/executeGraphql";
import { insertHouseholds } from "@/features/graphql/testing/fixtures";
import { API_RESTRICTION } from "./restriction";

vi.mock("@/db/client", () => import("@/db/testing/testDb"));

/*
 * トークンは発行したユーザーとして動き、家・猫を参照できるかは画面と同じリゾルバーが確かめる。公開したものの
 * どれかがそれを忘れると、他人の家の記録まで使えてしまうため、公開したすべての Query・Mutation で確かめる
 */
const schema = createGraphqlSchema(API_RESTRICTION);
const queryFields = Object.values(schema.getQueryType()?.getFields() ?? {});
const mutationFields = Object.values(
  schema.getMutationType()?.getFields() ?? {},
);

let db: TestDb;
let user: User;

beforeEach(async () => {
  ({ db } = await createTestDb());
  // user-1 は house-1 にいて、house-2 の other は別の人の猫
  ({ user } = await insertHouseholds(db));
  await db.insert(apiTokens).values({
    id: "token-1",
    userId: "user-1",
    name: "体重計",
    tokenHash: "h",
  });
  // 別の人の家のもの。`sampleValue` が作る ID と同じにする
  const others = { id: "item", householdId: "house-2" };
  await db.insert(foodProducts).values({
    ...others,
    name: "かりかり",
    kcalPer100g: 350,
    packageAmountG: 500,
    nutritionType: "complete",
    textureType: "dry",
  });
  await db.insert(feedingPresets).values({ ...others, name: "朝ごはん" });
  await db.insert(feedingSchedules).values({ ...others, time: "08:00" });
  await db.insert(memoLabels).values({ ...others, name: "病院" });
  await db.insert(expenseRecords).values({
    ...others,
    spentAt: new Date("2026-12-01T00:00:00Z"),
    amountYen: 500,
    category: "food",
  });
  await db.insert(weightRecords).values({
    id: "item",
    catId: "other",
    occurredAt: new Date("2026-12-01T00:00:00Z"),
    inputMethod: "direct",
    catWeightKg: 4,
  });
});

const run = (query: string, variables?: Record<string, unknown>) =>
  executeGraphql(user, query, variables, {
    schema,
    actor: { userId: "user-1", mcpClientId: null, apiTokenId: "token-1" },
  });

/** DB の中身のすべて。書き込みを断ったときに、何も変わっていないことを確かめる */
async function dumpDb() {
  const tables = await db.all<{ name: string }>(
    sql`SELECT name FROM sqlite_master WHERE type = 'table'`,
  );
  return Promise.all(
    tables.map(async ({ name }) => [
      name,
      await db.all(sql`SELECT * FROM ${sql.identifier(name)}`),
    ]),
  );
}

/** 引数の型から、送れる値を作る。家・猫は、別の人のものにする */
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
  const ids: Record<string, string> = {
    catId: "other",
    catIds: "other",
    householdId: "house-2",
  };
  const samples: Record<string, unknown> = {
    LocalDate: "2026-12-01",
    LocalTime: "10:00",
    Int: 1,
    Float: 1,
    Boolean: true,
    String: "名前",
    ID: ids[name] ?? "item",
  };
  return samples[getNamedType(type).name];
}

/** `id` が、家・猫そのものの ID のとき */
const OTHERS_ID: Record<string, string> = {
  cat: "other",
  updateCat: "other",
  household: "house-2",
  updateHousehold: "house-2",
};

function runWithOthersIds(
  operation: "query" | "mutation",
  { name, args, type }: GraphQLField<unknown, unknown>,
) {
  const variables = Object.fromEntries(
    args.map((arg) => [
      arg.name,
      arg.name === "id" && name in OTHERS_ID
        ? OTHERS_ID[name]
        : sampleValue(arg.type, arg.name),
    ]),
  );
  const declared = args.map((arg) => `$${arg.name}: ${arg.type}`).join(", ");
  const passed = args.map((arg) => `${arg.name}: $${arg.name}`).join(", ");
  const selection = isLeafType(getNamedType(type)) ? "" : "{ __typename }";
  return run(
    `${operation} (${declared}) { ${name}(${passed}) ${selection} }`,
    variables,
  );
}

describe("公開する範囲", () => {
  it("記録・猫・家の削除と、家のメンバー・アカウント・トークンを変える書き込みは公開しない", () => {
    const names = mutationFields.map(({ name }) => name);
    expect(names.length).toBeGreaterThan(30);
    expect(names.filter((name) => name.startsWith("delete")).sort()).toEqual([
      "deleteFeedingPreset",
      "deleteFeedingSchedule",
      "deleteMemoLabel",
    ]);
    expect(
      names.filter((name) =>
        /account|token|connection|log(in|out)|viewer|invitation|member$|owner|push|inquiry|export|calendar|memorial/i.test(
          name,
        ),
      ),
    ).toEqual([]);
  });

  it("ユーザーについて読めるのは、ID と名前だけ", () => {
    const viewer = schema.getType("Viewer");
    expect(isObjectType(viewer) && Object.keys(viewer.getFields())).toEqual([
      "id",
      "name",
    ]);
  });
});

describe("別の人の家・猫", () => {
  it.each(
    queryFields
      .filter(({ args }) => args.some(({ name }) => /id$/i.test(name)))
      .map((field) => [field.name, field] as const),
  )("%s は、存在しないものと区別せずに断る", async (_name, field) => {
    const result = await runWithOthersIds("query", field);
    expect(errorCodeOf(result)).toBe("NOT_FOUND");
  });

  it("一覧には含めない", async () => {
    expect(await run("{ cats { id } households { id } }")).toEqual({
      data: {
        cats: [{ id: "cat-1" }, { id: "memorial" }],
        households: [{ id: "house-1" }],
      },
    });
  });

  it.each(mutationFields.map((field) => [field.name, field] as const))(
    "%s は、何も書き込まずに断る",
    async (_name, field) => {
      const before = await dumpDb();
      const result = await runWithOthersIds("mutation", field);
      const { code, fieldErrors } = result.errors?.[0]?.extensions ?? {};
      // 家に足すものは、選べない家を選んだ入力の誤りとして断ることがある
      expect(
        code === "BAD_USER_INPUT" ? Object.keys(fieldErrors as object) : code,
      ).toEqual(code === "BAD_USER_INPUT" ? ["householdId"] : "NOT_FOUND");
      expect(await dumpDb()).toEqual(before);
    },
  );
});

it("記録を操作した人として、トークンを残す", async () => {
  const result = await run(
    `mutation {
      createWeightRecord(catId: "cat-1", input: {
        inputMethod: DIRECT, occurredDate: "2026-12-01", occurredTime: "10:00", catWeightKg: 4.2
      }) {
        record { contributions { contributors { userName tokenName } } }
      }
    }`,
  );
  expect(result.data.createWeightRecord.record.contributions).toEqual({
    contributors: [{ userName: "ユーザー1", tokenName: "体重計" }],
  });
  expect(await db.select().from(recordChangeLogs)).toEqual([
    expect.objectContaining({ userId: "user-1", apiTokenId: "token-1" }),
  ]);
});
