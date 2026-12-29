// @vitest-environment node
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiAccessLogs, apiTokens, type User, users } from "@/db/schema";
import { createTestDb, TEST_D1, type TestDb } from "@/db/testing/testDb";
import { DEFAULT_PERMISSIONS } from "@/features/external-access/domain/permissionRules";
import {
  errorCodeOf,
  executeGraphql,
} from "@/features/graphql/testing/executeGraphql";
import { insertHouseholds } from "@/features/graphql/testing/fixtures";
import { createApiToken, recordApiAccess } from "../application/mutations";
import { findApiTokenAccess } from "../infrastructure/queries";

vi.mock("@/db/client", () => import("@/db/testing/testDb"));

const NOW = new Date("2026-12-24T00:00:00Z");

let db: TestDb;
let queries: string[];
let user: User;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
  ({ db, queries } = await createTestDb());
  ({ user } = await insertHouseholds(db));
});
afterEach(() => {
  vi.useRealTimers();
});

const PERMISSIONS = `permissions {
  households {
    householdId operations
    cats { catId readableRecordTypes writableRecordTypes }
  }
  catalogOperations
}`;
const TOKEN = `id name expiresAt isExpired lastUsedAt createdAt ${PERMISSIONS}`;

/** cat-1 のごはん・投薬を読み、ごはんを書く */
const HOUSE = {
  householdId: "house-1",
  operations: ["FOOD_PRODUCT_READ", "CAT_UPDATE"],
  cats: [
    {
      catId: "cat-1",
      readableRecordTypes: ["FEEDING", "MEDICATION_DOSE"],
      writableRecordTypes: ["FEEDING"],
    },
  ],
};

const create = (input: object = {}, options: object = {}, as = user) =>
  executeGraphql(
    as,
    `mutation ($input: CreateApiTokenInput!) {
      createApiToken(input: $input) { token apiToken { ${TOKEN} } }
    }`,
    {
      input: {
        name: "バックアップ",
        expiration: "THIRTY_DAYS",
        permissions: { households: [HOUSE] },
        ...input,
      },
    },
    options,
  );
const update = (id: string, permissions: object) =>
  executeGraphql(
    user,
    `mutation ($id: ID!, $permissions: AccessPermissionsInput!) {
      updateApiTokenPermissions(id: $id, permissions: $permissions) {
        apiToken { ${TOKEN} }
      }
    }`,
    { id, permissions },
  );
const remove = (id: string) =>
  executeGraphql(user, "mutation ($id: ID!) { deleteApiToken(id: $id) }", {
    id,
  });
const list = async () =>
  (await executeGraphql(user, `{ viewer { apiTokens { ${TOKEN} } } }`)).data
    .viewer.apiTokens;

const ACCESS = {
  method: "GET",
  path: "/api/v2/graphql#cats",
  status: 200,
  ipAddress: null,
  userAgent: null,
};

const insertOthers = () =>
  createApiToken(
    "user-2",
    { name: "ほかの人", expiration: "none" },
    DEFAULT_PERMISSIONS,
    TEST_D1,
  );

describe("API トークンを発行する", () => {
  it("発行したときにだけトークンを返し、選んだ範囲で使える", async () => {
    const { data } = await create();
    const { token, apiToken } = data.createApiToken;

    expect(token).toMatch(/^canshi_[\w-]{43}$/);
    expect(apiToken).toEqual({
      id: expect.any(String),
      name: "バックアップ",
      expiresAt: "2027-01-23T00:00:00.000Z",
      isExpired: false,
      lastUsedAt: null,
      createdAt: expect.any(String),
      permissions: { households: [HOUSE], catalogOperations: [] },
    });
    expect(await findApiTokenAccess(token, TEST_D1)).toMatchObject({
      userId: "user-1",
      permissions: {
        readableHouseholdIds: ["house-1"],
        readableCatIds: ["cat-1"],
        readableRecordTypes: { "cat-1": ["feeding", "medicationDose"] },
        writableRecordTypes: { "cat-1": ["feeding"] },
        householdOperations: { "house-1": ["foodProduct:read", "cat:update"] },
        catalogOperations: [],
      },
    });
    expect(JSON.stringify(await list())).not.toContain(token);
  });

  it("期限なしにもできる", async () => {
    const { data } = await create({ expiration: "NEVER" });
    expect(data.createApiToken.apiToken.expiresAt).toBeNull();
  });

  it("許可できないものは、画面と同じく取り除く", async () => {
    const { data } = await create({
      permissions: {
        households: [
          {
            householdId: "house-1",
            cats: [
              // 書き込みは、読み取りも許可した種類だけ
              {
                catId: "cat-1",
                readableRecordTypes: ["POOP"],
                writableRecordTypes: ["POOP", "WATER"],
              },
              // メモリーへ移したねこには書き込めない
              {
                catId: "memorial",
                readableRecordTypes: ["POOP"],
                writableRecordTypes: ["POOP"],
              },
              { catId: "other", readableRecordTypes: ["POOP"] },
              { catId: "missing" },
            ],
          },
          { householdId: "house-2", operations: ["CAT_UPDATE"] },
          { householdId: "missing" },
        ],
        catalogOperations: ["CATALOG_FOOD_PRODUCT_READ"],
      },
    });
    const { households, catalogOperations } =
      data.createApiToken.apiToken.permissions;
    expect(households).toHaveLength(1);
    expect(households[0]).toMatchObject({
      householdId: "house-1",
      operations: [],
    });
    expect(households[0].cats).toHaveLength(2);
    expect(households[0].cats).toEqual(
      expect.arrayContaining([
        {
          catId: "cat-1",
          readableRecordTypes: ["POOP"],
          writableRecordTypes: ["POOP"],
        },
        {
          catId: "memorial",
          readableRecordTypes: ["POOP"],
          writableRecordTypes: [],
        },
      ]),
    );
    expect(catalogOperations).toEqual([]);
  });

  it("共通のごはん商品の操作は、admin だけが許可できる", async () => {
    const permissions = {
      households: [],
      catalogOperations: ["CATALOG_FOOD_PRODUCT_READ"],
    };
    for (const role of ["member", "admin"] as const) {
      const [updated] = await db
        .update(users)
        .set({ role })
        .where(eq(users.id, "user-1"))
        .returning();
      const viewer = await executeGraphql(
        updated,
        "{ viewer { canAllowCatalogOperations } }",
      );
      expect(viewer.data.viewer.canAllowCatalogOperations).toBe(
        role === "admin",
      );
      const { data } = await create({ permissions }, {}, updated);
      expect(data.createApiToken.apiToken.permissions).toEqual({
        ...permissions,
        ...(role === "member" && { catalogOperations: [] }),
      });
    }
  });

  it("名前と範囲の誤りは、画面と同じ文言で返す", async () => {
    const unnamed = await create({ name: " " });
    expect(unnamed.errors?.[0].extensions).toMatchObject({
      code: "BAD_USER_INPUT",
      fieldErrors: { name: ["トークンの名前を入力してください"] },
    });
    const tooMany = await create({
      permissions: {
        households: Array.from({ length: 1001 }, (_, index) => ({
          householdId: `house-${index}`,
        })),
      },
    });
    expect(tooMany.errors?.[0].extensions.fieldErrors).toEqual({
      permissions: [
        "許可する範囲を保存できませんでした。ページを読み込み直して、もう一度お試しください。",
      ],
    });
    expect(await db.select().from(apiTokens)).toEqual([]);
  });

  it("短い時間に集中したら断る", async () => {
    const result = await create(
      {},
      {
        env: {
          ACTION_RATE_LIMITER: { limit: async () => ({ success: false }) },
        },
      },
    );
    expect(errorCodeOf(result)).toBe("RATE_LIMITED");
    expect(await db.select().from(apiTokens)).toEqual([]);
  });
});

describe("発行した API トークン", () => {
  it("自分のものだけを、新しい順に返す。範囲は、トークンの数によらずまとめて読む", async () => {
    await insertOthers();
    const first = (await create({ expiration: "ONE_DAY" })).data.createApiToken;
    const second = (await create({ name: "2 つ目" })).data.createApiToken;
    await recordApiAccess(first.apiToken.id, ACCESS, NOW, TEST_D1);
    vi.setSystemTime(new Date("2026-12-26T00:00:00Z"));

    queries.length = 0;
    expect(await list()).toEqual([
      second.apiToken,
      { ...first.apiToken, isExpired: true, lastUsedAt: NOW.toISOString() },
    ]);
    // トークンの一覧と、範囲を選べる家・猫・ユーザー
    expect(queries).toHaveLength(4);
  });

  it("1 つを読む。ほかのユーザーのものは、存在しないものと同じエラーにする", async () => {
    const { apiToken } = (await create()).data.createApiToken;
    const read = (id: string) =>
      executeGraphql(
        user,
        `query ($id: ID!) { apiToken(id: $id) { ${TOKEN} } }`,
        {
          id,
        },
      );
    expect((await read(apiToken.id)).data.apiToken).toEqual(apiToken);
    const [others, missing] = [
      await read((await insertOthers()).id),
      await read("missing"),
    ];
    expect(errorCodeOf(others)).toBe("NOT_FOUND");
    expect(others.errors?.[0].message).toBe(missing.errors?.[0].message);
  });

  it("範囲を変えると、前の範囲はすべて置き換わる", async () => {
    const { apiToken, token } = (await create()).data.createApiToken;
    const { data } = await update(apiToken.id, {
      households: [{ householdId: "house-1" }],
    });
    expect(data.updateApiTokenPermissions.apiToken).toEqual({
      ...apiToken,
      permissions: {
        households: [{ householdId: "house-1", operations: [], cats: [] }],
        catalogOperations: [],
      },
    });
    expect((await findApiTokenAccess(token, TEST_D1))?.permissions).toEqual({
      ...DEFAULT_PERMISSIONS,
      readableHouseholdIds: ["house-1"],
    });
  });

  it("削除すると、トークンは使えなくなり、アクセスの履歴も消える", async () => {
    const { apiToken, token } = (await create()).data.createApiToken;
    await recordApiAccess(apiToken.id, ACCESS, NOW, TEST_D1);
    expect((await remove(apiToken.id)).data.deleteApiToken).toBe(apiToken.id);
    expect(await findApiTokenAccess(token, TEST_D1)).toBeNull();
    expect(await db.select().from(apiAccessLogs)).toEqual([]);
  });

  it("ほかのユーザーのものは、変えることも消すこともできない", async () => {
    const { id, token } = await insertOthers();
    expect(errorCodeOf(await update(id, { households: [HOUSE] }))).toBe(
      "NOT_FOUND",
    );
    expect(errorCodeOf(await remove(id))).toBe("NOT_FOUND");
    expect((await findApiTokenAccess(token, TEST_D1))?.permissions).toEqual(
      DEFAULT_PERMISSIONS,
    );
  });
});
