// @vitest-environment node
import { and, eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as schema from "@/db/schema";
import { createTestDb, TEST_D1, type TestDb } from "@/db/testing/testDb";
import { DELETED_USER_NAME } from "@/domain/account-deletion/accountDeletion";
import { getAccountDeletionPlan } from "@/infrastructure/account-deletion/queries";
import {
  dumpTables,
  insertAccountRows,
  insertFullHousehold,
} from "@/testing/account-deletion/fixtures";
import { type AccountDeletionEnv, deleteAccount } from "./deleteAccount";

vi.mock("@/db/client", () => import("@/db/testing/testDb"));

const auth0 = vi.hoisted(() => ({ deleteAuth0Users: vi.fn() }));
vi.mock("@/infrastructure/auth/auth0Users", () => auth0);

const ME = { id: "me", email: "me@example.com" };
let db: TestDb;
const deletedKeys: string[] = [];
const bucketDelete = vi.fn();
const env = {
  DB: TEST_D1,
  MEDIA_BUCKET: { delete: bucketDelete },
  AUTH0_DOMAIN: "tenant.example.com",
  AUTH0_CLIENT_ID: "client-id",
  AUTH0_CLIENT_SECRET: "client-secret",
} as unknown as AccountDeletionEnv;

beforeEach(async () => {
  ({ db } = await createTestDb());
  deletedKeys.length = 0;
  bucketDelete.mockReset().mockImplementation(async (keys: string[]) => {
    deletedKeys.push(...keys);
  });
  auth0.deleteAuth0Users.mockReset().mockResolvedValue(undefined);
  await db.insert(schema.users).values([
    { id: "me", name: "わたし", email: ME.email, role: "admin" },
    { id: "family", name: "家族", email: "family@example.com" },
    { id: "parent", name: "親", email: "parent@example.com" },
  ]);
  // 引き継ぐ家・抜ける家と、家族のアカウント。記録は、消す人が付けたものにする
  await insertFullHousehold(db, {
    householdId: "shared",
    members: [
      { userId: "me", role: "owner" },
      { userId: "family", role: "member" },
    ],
    actorId: "me",
  });
  await insertFullHousehold(db, {
    householdId: "parents",
    members: [
      { userId: "parent", role: "owner" },
      { userId: "me", role: "member" },
    ],
    actorId: "me",
  });
  await insertAccountRows(db, "family");
});

afterEach(() => {
  vi.restoreAllMocks();
});

async function insertSolo() {
  await insertFullHousehold(db, {
    householdId: "solo",
    members: [{ userId: "me", role: "owner" }],
    actorId: "me",
  });
}

const SUCCESSORS = [{ householdId: "shared", userId: "family" }];

async function run({
  version,
  successors = SUCCESSORS,
  env: target = env,
}: {
  version?: string;
  successors?: typeof SUCCESSORS;
  env?: AccountDeletionEnv;
} = {}) {
  return deleteAccount(
    ME,
    {
      version: version ?? (await getAccountDeletionPlan("me", TEST_D1)).version,
      successors,
    },
    target,
  );
}

describe("deleteAccount", () => {
  it("自分だけの家とアカウントの情報をすべて消し、ほかの家の記録は残す", async () => {
    // 消したあとの状態を、消すものを入れる前の状態と比べる
    const before = await dumpTables(db);
    await insertSolo();
    await insertAccountRows(db, "me");
    const full = await dumpTables(db);
    // どのテーブルにも、消えるはずの行を入れてあること。テーブルを足したら、fixtures.ts に行を足すか、
    // アカウントの削除と関係がなければここに足す
    const unrelated = [
      "announcements",
      "catalog_food_products",
      "email_sends",
      "notification_preferences",
      "users",
    ];
    for (const [table, rows] of Object.entries(full)) {
      if (!unrelated.includes(table)) {
        expect(rows.length, table).toBeGreaterThan(before[table].length);
      }
    }

    expect(await run()).toEqual({ ok: true });

    const after = await dumpTables(db);
    const {
      users: beforeUsers,
      household_members,
      cat_revisions: beforeRevisions,
      ...untouched
    } = before;
    expect(after).toMatchObject(untouched);
    // 残る家のねこの番号は、メンバーが減ったことで増える（src/db/README.md）
    expect(after.cat_revisions.map(({ catId }) => catId)).toEqual(
      beforeRevisions.map(({ catId }) => catId),
    );
    for (const [table, rows] of Object.entries(untouched)) {
      expect(after[table], table).toHaveLength(rows.length);
    }
    expect(after.household_members).toEqual([
      expect.objectContaining({
        householdId: "shared",
        userId: "family",
        role: "owner",
      }),
      expect.objectContaining({ householdId: "parents", userId: "parent" }),
    ]);
    // 家に残る記録の履歴のために、名前だけを残す
    expect(after.users.find(({ id }) => id === "me")).toMatchObject({
      name: "わたし",
      email: null,
      iconMediaAssetId: null,
      role: "member",
      deletedAt: expect.any(Date),
      deletionId: expect.any(String),
    });
    expect(after.users.filter(({ id }) => id !== "me")).toEqual(
      beforeUsers.filter(({ id }) => id !== "me"),
    );
  });

  it("消した家・ねこ・アイコンの写真と、記録の出力の zip だけを R2 から消す", async () => {
    await insertSolo();
    await insertAccountRows(db, "me");
    await run();
    const mediaTypes = [
      "cat_profile",
      "expense",
      "food_product",
      "poop_record",
    ];
    // 作っている途中のサムネイルと、動画の 1 場面も残さない
    const withDerived = (key: string) => [
      key,
      `${key}.thumb.webp`,
      `${key}.frame`,
    ];
    expect(deletedKeys.sort()).toEqual(
      [
        ...withDerived("me-pending"),
        ...withDerived("me-user_icon"),
        "solo-export.zip",
        ...mediaTypes.flatMap((type) => [
          ...withDerived(`solo-media-${type}`),
          `solo-thumbnail-${type}`,
        ]),
      ].sort(),
    );
  });

  it("残る記録の履歴がなければ、名前も消す", async () => {
    await db.delete(schema.recordChangeLogs);
    await insertSolo();
    await run();
    const [me] = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.id, "me"));
    expect(me.name).toBe(DELETED_USER_NAME);
  });

  it("使われていない招待は消し、使われた招待は残す", async () => {
    await db.insert(schema.householdInvitations).values({
      id: "unused",
      householdId: "shared",
      tokenHash: "unused",
      createdByUserId: "me",
      expiresAt: new Date(),
    });
    await run();
    const invitations = await db.select().from(schema.householdInvitations);
    expect(invitations.map(({ id }) => id).sort()).toEqual([
      "parents-invitation",
      "shared-invitation",
    ]);
  });

  it("残る家の記録から使われているごはん商品は、家から切り離して残す", async () => {
    await insertSolo();
    await db.insert(schema.feedingRecordItems).values({
      id: "moved",
      feedingRecordId: "shared-feeding",
      foodProductId: "solo-food",
    });
    expect(await run()).toEqual({ ok: true });
    const [food] = await db
      .select()
      .from(schema.foodProducts)
      .where(eq(schema.foodProducts.id, "solo-food"));
    expect(food.householdId).toBeNull();
    expect(deletedKeys).not.toContain("solo-media-food_product");
  });

  it("どの家にも入っていなければ、アカウントだけを消す", async () => {
    await db
      .delete(schema.householdMembers)
      .where(eq(schema.householdMembers.userId, "me"));
    expect(await run({ successors: [] })).toEqual({ ok: true });
  });

  it("ねこや家の数が多くても、バインドパラメーターの上限を超えない", async () => {
    for (let i = 0; i < 40; i++) {
      await db
        .insert(schema.households)
        .values({ id: `house-${i}`, name: `家${i}` });
      await db
        .insert(schema.householdMembers)
        .values({ householdId: `house-${i}`, userId: "me", role: "owner" });
      await db.insert(schema.cats).values(
        [0, 1, 2].map((n) => ({
          id: `cat-${i}-${n}`,
          name: "ねこ",
          sex: "male" as const,
          householdId: `house-${i}`,
        })),
      );
    }
    expect(await run()).toEqual({ ok: true });
    expect(await db.select().from(schema.cats)).toHaveLength(2);
  });

  describe("何も変えない場合", () => {
    async function expectUnchanged(
      action: () => ReturnType<typeof run>,
      reason: string,
    ) {
      const before = await dumpTables(db);
      expect(await action()).toEqual({ ok: false, reason });
      expect(await dumpTables(db)).toEqual(before);
      expect(deletedKeys).toEqual([]);
    }

    it("確かめた内容と、今の状態が違う", async () => {
      const { version } = await getAccountDeletionPlan("me", TEST_D1);
      await insertSolo();
      await expectUnchanged(() => run({ version }), "changed");
      expect(auth0.deleteAuth0Users).not.toHaveBeenCalled();
    });

    it.each([
      ["選んでいない", []],
      ["家のメンバーではない", [{ householdId: "shared", userId: "parent" }]],
      ["自分を選んでいる", [{ householdId: "shared", userId: "me" }]],
      [
        "引き継がない家にも選んでいる",
        [...SUCCESSORS, { householdId: "parents", userId: "parent" }],
      ],
      ["同じ家に 2 人選んでいる", [...SUCCESSORS, ...SUCCESSORS]],
    ])("次のオーナーを%s", async (_, successors) => {
      await expectUnchanged(() => run({ successors }), "successors");
      expect(auth0.deleteAuth0Users).not.toHaveBeenCalled();
    });

    it("Auth0 のユーザーを消せない", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      auth0.deleteAuth0Users.mockRejectedValue(new Error("失敗"));
      await expectUnchanged(() => run(), "unavailable");
    });

    it("途中の文が失敗すると、すべて元に戻す", async () => {
      await insertSolo();
      const before = await dumpTables(db);
      const { version } = await getAccountDeletionPlan("me", TEST_D1);
      const batch = db.batch.bind(db);
      vi.spyOn(db, "batch").mockImplementation((statements) =>
        batch([
          ...statements,
          Promise.reject(new Error("失敗")),
        ] as unknown as typeof statements),
      );
      await expect(run({ version })).rejects.toThrow("失敗");
      expect(await dumpTables(db)).toEqual(before);
    });
  });

  // 計画を読み直してから batch を実行するまでの間に変わった場合。Auth0 の削除の間に起きたことにする
  describe("削除の直前に、家の状態が変わった場合は何も変えない", () => {
    const member = (householdId: string, userId: string) =>
      and(
        eq(schema.householdMembers.householdId, householdId),
        eq(schema.householdMembers.userId, userId),
      );
    it.each<[string, () => Promise<unknown>]>([
      [
        "自分だけの家に、家族が参加した",
        () =>
          db
            .insert(schema.householdMembers)
            .values({ householdId: "solo", userId: "family" }),
      ],
      [
        "自分だけの家に、ねこが登録された",
        () =>
          db.insert(schema.cats).values({
            id: "new",
            name: "new",
            sex: "male",
            householdId: "solo",
          }),
      ],
      [
        "自分だけの家のねこが、別のねこに変わった",
        async () => {
          await db.insert(schema.cats).values({
            id: "new",
            name: "new",
            sex: "male",
            householdId: "solo",
          });
          await db
            .update(schema.cats)
            .set({ householdId: "shared" })
            .where(eq(schema.cats.id, "solo-cat"));
        },
      ],
      [
        "引き継ぐ人が家から抜けた",
        () =>
          db.delete(schema.householdMembers).where(member("shared", "family")),
      ],
      [
        "ほかの人の家のオーナーになった",
        () =>
          db
            .update(schema.householdMembers)
            .set({ role: "owner" })
            .where(member("parents", "me")),
      ],
      [
        "別の家に参加した",
        async () => {
          await db.insert(schema.households).values({ id: "new", name: "new" });
          await db
            .insert(schema.householdMembers)
            .values({ householdId: "new", userId: "me" });
        },
      ],
      [
        "ほかの人の家から外された",
        () => db.delete(schema.householdMembers).where(member("parents", "me")),
      ],
      [
        "別の端末から、先に削除された",
        () =>
          db
            .update(schema.users)
            .set({ deletedAt: new Date(), deletionId: "other" })
            .where(eq(schema.users.id, "me")),
      ],
    ])("%s", async (_, change) => {
      await insertSolo();
      await insertAccountRows(db, "me");
      let before = {};
      auth0.deleteAuth0Users.mockImplementation(async () => {
        await change();
        before = await dumpTables(db);
      });
      expect(await run()).toEqual({ ok: false, reason: "changed" });
      expect(await dumpTables(db)).toEqual(before);
      expect(deletedKeys).toEqual([]);
    });
  });

  it("R2 のファイルを消せなくても、削除は成功にする", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await insertSolo();
    bucketDelete.mockRejectedValue(new Error("失敗"));
    expect(await run()).toEqual({ ok: true });
  });

  it("ログインに使っているメールアドレスのユーザーを Auth0 から消す", async () => {
    await run();
    expect(auth0.deleteAuth0Users).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        domain: "tenant.example.com",
        clientId: "client-id",
      }),
      ME.email,
    );
  });

  it("開発用のログインを使う環境では、Auth0 を呼ばない", async () => {
    expect(
      await run({
        env: { ...env, DANGEROUSLY_ENABLE_DEVELOPMENT_LOGIN: "true" },
      }),
    ).toEqual({ ok: true });
    expect(auth0.deleteAuth0Users).not.toHaveBeenCalled();
  });
});
