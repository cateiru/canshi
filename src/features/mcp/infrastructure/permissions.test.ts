// @vitest-environment node

import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/sql-js";
import { migrate } from "drizzle-orm/sql-js/migrator";
import initSqlJs from "sql.js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { getDb } from "@/db/client";
import {
  cats,
  householdMembers,
  households,
  mcpPermissions,
  users,
} from "@/db/schema";
import { TEST_D1 } from "@/db/testing/testDb";
import {
  DEFAULT_PERMISSIONS,
  isCatAllowed,
  isHouseholdAllowed,
} from "@/features/external-access/domain/permissionRules";
import {
  deleteMcpPermissions,
  getMcpPermissions,
  getMcpPermissionTree,
  saveMcpPermissionsFromForm,
} from "./permissions";

const { listCatsForUser } = await import(
  "@/features/households/infrastructure/queries"
);

// `src/features/auth/sessions.test.ts` と同様に `getDb` をテスト用の sql.js に差し替える
let db: ReturnType<typeof getDb>;
vi.mock("@/db/client", () => ({
  getDb: () => db,
}));
// 猫の一覧を読んだあとにメモリーへ移された場合を再現するため、読んだ一覧を差し替えられるようにする
let staleCats: Awaited<
  ReturnType<
    typeof import("@/features/households/infrastructure/queries")["listCatsForUser"]
  >
> | null = null;
vi.mock(
  "@/features/households/infrastructure/queries",
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import("@/features/households/infrastructure/queries")
      >();
    return {
      ...actual,
      listCatsForUser: async (
        ...args: Parameters<typeof actual.listCatsForUser>
      ) => staleCats ?? actual.listCatsForUser(...args),
    };
  },
);

beforeEach(async () => {
  const SQL = await initSqlJs();
  db = drizzle(new SQL.Database()) as unknown as ReturnType<typeof getDb>;
  await migrate(db as unknown as ReturnType<typeof drizzle>, {
    migrationsFolder: "./drizzle",
  });
  // sql.js は `db.batch`（D1 専用）を持たないため、順番に実行するだけの簡易実装で補う
  // biome-ignore lint/suspicious/noExplicitAny: テスト用に D1 の batch を簡易実装する
  (db as any).batch = async (statements: PromiseLike<unknown>[]) => {
    const results: unknown[] = [];
    for (const statement of statements) {
      results.push(await statement);
    }
    return results;
  };
  staleCats = null;

  await db.insert(users).values([
    { id: "user-1", name: "ユーザー1" },
    { id: "user-2", name: "ユーザー2" },
  ]);
  await db.insert(households).values([
    { id: "house-1", name: "家1" },
    { id: "house-2", name: "家2" },
  ]);
  await db.insert(householdMembers).values([
    { householdId: "house-1", userId: "user-1", role: "owner" },
    { householdId: "house-2", userId: "user-2", role: "owner" },
  ]);
  await db.insert(cats).values([
    {
      id: "cat-1",
      name: "たま",
      sex: "female",
      householdId: "house-1",
      createdAt: new Date("2026-01-01T00:00:00Z"),
    },
    {
      id: "cat-2",
      name: "みけ",
      sex: "female",
      householdId: "house-1",
      createdAt: new Date("2026-02-01T00:00:00Z"),
    },
    {
      id: "cat-3",
      name: "くろ",
      sex: "male",
      householdId: "house-2",
      createdAt: new Date("2026-01-01T00:00:00Z"),
    },
  ]);
});

function form(value: unknown) {
  const formData = new FormData();
  formData.set("mcpPermissions", JSON.stringify(value));
  return formData;
}

describe("getMcpPermissions", () => {
  it("保存していない接続は、何も許可していない状態を返す", async () => {
    expect(await getMcpPermissions("user-1", "client-1", TEST_D1)).toEqual(
      DEFAULT_PERMISSIONS,
    );
  });

  it("範囲の列を指定せずに保存した接続は、何も許可していない", async () => {
    await db
      .insert(mcpPermissions)
      .values({ userId: "user-1", clientId: "client-1" });

    expect(await getMcpPermissions("user-1", "client-1", TEST_D1)).toEqual(
      DEFAULT_PERMISSIONS,
    );
  });

  it("知らない記録の種類・操作が保存されていても読み飛ばす", async () => {
    await db.insert(mcpPermissions).values({
      userId: "user-1",
      clientId: "client-1",
      readableHouseholdIds: ["house-1"],
      readableCatIds: ["cat-1"],
      readableRecordTypes: { "cat-1": ["poop", "removed-type"] },
      writableRecordTypes: { "cat-1": ["feeding", "removed-type"] },
      householdOperations: {
        "house-1": ["foodProduct:read", "removed-operation"],
      },
      catalogOperations: ["catalogFoodProduct:read", "removed-operation"],
    });

    expect(await getMcpPermissions("user-1", "client-1", TEST_D1)).toEqual({
      readableHouseholdIds: ["house-1"],
      readableCatIds: ["cat-1"],
      readableRecordTypes: { "cat-1": ["poop"] },
      writableRecordTypes: { "cat-1": ["feeding"] },
      householdOperations: { "house-1": ["foodProduct:read"] },
      catalogOperations: ["catalogFoodProduct:read"],
    });
  });
});

describe("saveMcpPermissionsFromForm", () => {
  it("ユーザーの家・猫だけを保存し、もう一度保存すると置き換える", async () => {
    expect(
      await saveMcpPermissionsFromForm(
        "user-1",
        "client-1",
        form({
          // ほかのユーザーの家（house-2）・猫（cat-3）は保存しない
          readableHouseholdIds: ["house-1", "house-2"],
          readableCatIds: ["cat-1", "cat-3"],
          readableRecordTypes: {
            "cat-1": ["water", "feeding"],
            "cat-3": ["water"],
          },
          writableRecordTypes: { "cat-1": ["feeding"], "cat-3": ["feeding"] },
          householdOperations: {
            "house-1": ["foodProduct:read"],
            "house-2": ["foodProduct:read"],
          },
        }),
        TEST_D1,
      ),
    ).toBe(true);
    expect(await getMcpPermissions("user-1", "client-1", TEST_D1)).toEqual({
      readableHouseholdIds: ["house-1"],
      readableCatIds: ["cat-1"],
      readableRecordTypes: { "cat-1": ["feeding", "water"] },
      writableRecordTypes: { "cat-1": ["feeding"] },
      householdOperations: { "house-1": ["foodProduct:read"] },
      catalogOperations: [],
    });

    expect(
      await saveMcpPermissionsFromForm(
        "user-1",
        "client-1",
        form({
          readableHouseholdIds: ["house-1"],
          readableCatIds: [],
          readableRecordTypes: {},
        }),
        TEST_D1,
      ),
    ).toBe(true);
    expect(await getMcpPermissions("user-1", "client-1", TEST_D1)).toEqual({
      ...DEFAULT_PERMISSIONS,
      readableHouseholdIds: ["house-1"],
    });
    // ほかのユーザーの範囲・同じユーザーのほかの接続の範囲には影響しない
    expect(await getMcpPermissions("user-2", "client-1", TEST_D1)).toEqual(
      DEFAULT_PERMISSIONS,
    );
    expect(await getMcpPermissions("user-1", "client-2", TEST_D1)).toEqual(
      DEFAULT_PERMISSIONS,
    );
  });

  it("猫の一覧を読んだあとにメモリーへ移された猫には、書き込みの許可を保存しない", async () => {
    staleCats = await listCatsForUser("user-1", TEST_D1);
    await db
      .update(cats)
      .set({ memorialDate: "2026-07-10" })
      .where(eq(cats.id, "cat-1"));

    await saveMcpPermissionsFromForm(
      "user-1",
      "client-1",
      form({
        readableHouseholdIds: ["house-1"],
        readableCatIds: ["cat-1", "cat-2"],
        readableRecordTypes: { "cat-1": ["feeding"], "cat-2": ["memo"] },
        writableRecordTypes: { "cat-1": ["feeding"], "cat-2": ["memo"] },
      }),
      TEST_D1,
    );

    expect(
      (await getMcpPermissions("user-1", "client-1", TEST_D1))
        .writableRecordTypes,
    ).toEqual({ "cat-2": ["memo"] });
  });

  it("保存した後に登録した猫・参加した家は、許可し直すまで読み取れない", async () => {
    await saveMcpPermissionsFromForm(
      "user-1",
      "client-1",
      form({
        readableHouseholdIds: ["house-1"],
        readableCatIds: ["cat-1", "cat-2"],
        readableRecordTypes: { "cat-1": ["feeding"], "cat-2": ["feeding"] },
      }),
      TEST_D1,
    );

    await db.insert(cats).values({
      id: "cat-new",
      name: "しろ",
      sex: "male",
      householdId: "house-1",
    });
    await db
      .insert(householdMembers)
      .values({ householdId: "house-2", userId: "user-1", role: "member" });

    const permissions = await getMcpPermissions("user-1", "client-1", TEST_D1);
    expect(
      isCatAllowed(permissions, { id: "cat-1", householdId: "house-1" }),
    ).toBe(true);
    expect(
      isCatAllowed(permissions, { id: "cat-new", householdId: "house-1" }),
    ).toBe(false);
    expect(isHouseholdAllowed(permissions, "house-2")).toBe(false);
    expect(
      isCatAllowed(permissions, { id: "cat-3", householdId: "house-2" }),
    ).toBe(false);

    const { households } = await getMcpPermissionTree(
      "user-1",
      "client-1",
      TEST_D1,
    );
    expect(
      households.map(({ id, checked, cats }) => ({
        id,
        checked,
        cats: cats.map(({ id, checked }) => ({ id, checked })),
      })),
    ).toEqual([
      {
        id: "house-1",
        checked: true,
        cats: [
          { id: "cat-1", checked: true },
          { id: "cat-2", checked: true },
          { id: "cat-new", checked: false },
        ],
      },
      {
        id: "house-2",
        checked: false,
        cats: [{ id: "cat-3", checked: false }],
      },
    ]);
  });

  it("共通のごはん商品の操作は、admin のユーザーのときだけ保存する", async () => {
    const value = {
      readableHouseholdIds: [],
      readableCatIds: [],
      readableRecordTypes: {},
      catalogOperations: ["catalogFoodProduct:read"],
    };
    await saveMcpPermissionsFromForm(
      "user-1",
      "client-1",
      form(value),
      TEST_D1,
    );
    expect(
      (await getMcpPermissions("user-1", "client-1", TEST_D1))
        .catalogOperations,
    ).toEqual([]);

    await db.update(users).set({ role: "admin" }).where(eq(users.id, "user-1"));
    await saveMcpPermissionsFromForm(
      "user-1",
      "client-1",
      form(value),
      TEST_D1,
    );
    expect(
      (await getMcpPermissions("user-1", "client-1", TEST_D1))
        .catalogOperations,
    ).toEqual(["catalogFoodProduct:read"]);
  });

  it("形が正しくなければ保存しない", async () => {
    const formData = new FormData();
    formData.set("mcpPermissions", "{");

    expect(
      await saveMcpPermissionsFromForm("user-1", "client-1", formData, TEST_D1),
    ).toBe(false);
    expect(await db.select().from(mcpPermissions)).toEqual([]);
  });
});

describe("deleteMcpPermissions", () => {
  it("指定した接続の範囲だけを消す", async () => {
    await db.insert(mcpPermissions).values([
      { userId: "user-1", clientId: "client-1", readableCatIds: ["cat-1"] },
      { userId: "user-1", clientId: "client-2", readableCatIds: ["cat-2"] },
    ]);

    await deleteMcpPermissions("user-1", "client-1", TEST_D1);

    expect(await getMcpPermissions("user-1", "client-1", TEST_D1)).toEqual(
      DEFAULT_PERMISSIONS,
    );
    expect(
      (await getMcpPermissions("user-1", "client-2", TEST_D1)).readableCatIds,
    ).toEqual(["cat-2"]);
  });
});

describe("getMcpPermissionTree", () => {
  it("ユーザーの家ごとに、猫を登録した順に並べてチェックの状態を返す", async () => {
    await saveMcpPermissionsFromForm(
      "user-1",
      "client-1",
      form({
        readableHouseholdIds: ["house-1"],
        readableCatIds: ["cat-1"],
        readableRecordTypes: {},
      }),
      TEST_D1,
    );

    const { households } = await getMcpPermissionTree(
      "user-1",
      "client-1",
      TEST_D1,
    );

    expect(households).toHaveLength(1);
    expect(households[0]).toMatchObject({
      id: "house-1",
      name: "家1",
      checked: true,
    });
    expect(
      households[0].cats.map(({ id, checked }) => ({ id, checked })),
    ).toEqual([
      { id: "cat-1", checked: true },
      { id: "cat-2", checked: false },
    ]);
  });

  it("共通のごはん商品の操作は、admin のユーザーのときだけ返す", async () => {
    await db.insert(mcpPermissions).values({
      userId: "user-1",
      clientId: "client-1",
      catalogOperations: ["catalogFoodProduct:create"],
    });

    expect(
      (await getMcpPermissionTree("user-1", "client-1", TEST_D1))
        .catalogOperations,
    ).toBeNull();

    await db.update(users).set({ role: "admin" }).where(eq(users.id, "user-1"));
    expect(
      (await getMcpPermissionTree("user-1", "client-1", TEST_D1))
        .catalogOperations,
    ).toEqual(["catalogFoodProduct:create"]);
  });
});
