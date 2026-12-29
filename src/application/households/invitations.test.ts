// @vitest-environment node

import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/sql-js";
import { migrate } from "drizzle-orm/sql-js/migrator";
import initSqlJs from "sql.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { getDb } from "@/db/client";
import {
  householdInvitations,
  householdMembers,
  households,
  mediaAssets,
  users,
} from "@/db/schema";
import { TEST_D1 } from "@/db/testing/testDb";
import { HOUSEHOLD_INVITATION_MAX_AGE_SECONDS } from "@/domain/entity/household";
import { listPendingHouseholdInvitations } from "@/infrastructure/households/queries";
import {
  acceptHouseholdInvitation,
  createHouseholdInvitation,
  getHouseholdInvitationPreview,
  revokeHouseholdInvitation,
} from "./invitations";
import { leaveHousehold, removeHouseholdMember } from "./management";
import { transferHouseholdOwnership } from "./ownership";

// `management.test.ts` と同様に `getDb` をテスト用の sql.js に差し替える
let db: ReturnType<typeof getDb>;
vi.mock("@/db/client", () => ({
  getDb: () => db,
}));

beforeEach(async () => {
  const SQL = await initSqlJs();
  db = drizzle(new SQL.Database()) as unknown as ReturnType<typeof getDb>;
  await migrate(db as unknown as ReturnType<typeof drizzle>, {
    migrationsFolder: "./drizzle",
  });
  // sql.js は `db.batch`（D1 専用）を持たないため、順番に実行するだけの簡易実装で補う。
  // D1 の batch は 1 トランザクションとして実行され他の batch と混ざらないため、
  // 同時に呼ばれた batch も 1 つずつ直列に実行する（`cats/applyProfileImage.test.ts` と同様）
  let batchQueue: Promise<unknown> = Promise.resolve();
  // biome-ignore lint/suspicious/noExplicitAny: テスト用に D1 の batch を簡易実装する
  (db as any).batch = (statements: PromiseLike<unknown>[]) => {
    const run = batchQueue.then(async () => {
      const results: unknown[] = [];
      for (const statement of statements) {
        results.push(await statement);
      }
      return results;
    });
    batchQueue = run.catch(() => {});
    return run;
  };
  await db.insert(users).values([
    { id: "owner", name: "オーナー" },
    { id: "member", name: "家族" },
    { id: "guest", name: "招待された人" },
    { id: "another-guest", name: "別の招待された人" },
  ]);
  await db.insert(households).values({ id: "home", name: "わが家" });
  await db.insert(householdMembers).values([
    { householdId: "home", userId: "owner", role: "owner" },
    { householdId: "home", userId: "member" },
  ]);
});

afterEach(() => {
  vi.useRealTimers();
});

async function issueInvitation() {
  const result = await createHouseholdInvitation("home", "owner", TEST_D1);
  if (!result.ok) {
    throw new Error(result.error);
  }
  return result;
}

async function getMemberIds() {
  const rows = await db
    .select({ userId: householdMembers.userId })
    .from(householdMembers)
    .where(eq(householdMembers.householdId, "home"));
  return rows.map((row) => row.userId).sort();
}

describe("createHouseholdInvitation", () => {
  it("オーナーは招待を発行でき、トークンのハッシュだけが保存される", async () => {
    const { token, expiresAt } = await issueInvitation();

    const rows = await db.select().from(householdInvitations);
    expect(rows).toHaveLength(1);
    expect(rows[0].householdId).toBe("home");
    expect(rows[0].createdByUserId).toBe("owner");
    expect(rows[0].tokenHash).not.toBe(token);
    expect(rows[0].expiresAt.getTime()).toBe(
      Math.floor(expiresAt.getTime() / 1000) * 1000,
    );
    expect(rows[0].acceptedByUserId).toBeNull();
  });

  it("オーナー以外のメンバー・家に所属していないユーザーは発行できない", async () => {
    expect(
      (await createHouseholdInvitation("home", "member", TEST_D1)).ok,
    ).toBe(false);
    expect((await createHouseholdInvitation("home", "guest", TEST_D1)).ok).toBe(
      false,
    );
    expect(await db.select().from(householdInvitations)).toHaveLength(0);
  });

  it("移譲で元のオーナーになったユーザーは発行できない", async () => {
    await transferHouseholdOwnership("home", "owner", "member", TEST_D1);
    expect((await createHouseholdInvitation("home", "owner", TEST_D1)).ok).toBe(
      false,
    );
    expect(
      (await createHouseholdInvitation("home", "member", TEST_D1)).ok,
    ).toBe(true);
  });

  it("期限切れで未使用の招待は、次に発行したときに削除される", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-10-01T00:00:00Z"));
    await issueInvitation();

    vi.setSystemTime(
      new Date(
        Date.parse("2026-10-01T00:00:00Z") +
          HOUSEHOLD_INVITATION_MAX_AGE_SECONDS * 1000,
      ),
    );
    await issueInvitation();
    expect(await db.select().from(householdInvitations)).toHaveLength(1);
  });
});

describe("listPendingHouseholdInvitations", () => {
  it("同じ秒に発行した招待も、新しく発行した順に並ぶ", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-10-01T00:00:00Z"));
    const older = await issueInvitation();
    const newer = await issueInvitation();

    // 先頭（新しい方）を無効化すると、後から発行した招待だけが使えなくなる
    const [first] = await listPendingHouseholdInvitations("home", TEST_D1);
    await revokeHouseholdInvitation("home", "owner", first.id, TEST_D1);
    expect(
      (await getHouseholdInvitationPreview(newer.token, "guest", TEST_D1))
        .status,
    ).toBe("invalid");
    expect(
      (await getHouseholdInvitationPreview(older.token, "guest", TEST_D1))
        .status,
    ).toBe("valid");
  });

  it("未使用で期限内の招待だけを返す", async () => {
    const used = await issueInvitation();
    await acceptHouseholdInvitation(used.token, "guest", TEST_D1);
    await issueInvitation();

    const pending = await listPendingHouseholdInvitations("home", TEST_D1);
    expect(pending).toHaveLength(1);
    expect(pending[0].createdByName).toBe("オーナー");
  });
});

describe("revokeHouseholdInvitation", () => {
  it("オーナーは招待を無効化でき、無効化した招待では参加できない", async () => {
    const { token } = await issueInvitation();
    const [{ id }] = await listPendingHouseholdInvitations("home", TEST_D1);

    expect(
      await revokeHouseholdInvitation("home", "owner", id, TEST_D1),
    ).toEqual({
      ok: true,
    });
    expect(
      await getHouseholdInvitationPreview(token, "guest", TEST_D1),
    ).toEqual({
      status: "invalid",
    });
    expect((await acceptHouseholdInvitation(token, "guest", TEST_D1)).ok).toBe(
      false,
    );
    expect(await getMemberIds()).toEqual(["member", "owner"]);
  });

  it("オーナー以外は無効化できない", async () => {
    await issueInvitation();
    const [{ id }] = await listPendingHouseholdInvitations("home", TEST_D1);

    expect(
      (await revokeHouseholdInvitation("home", "member", id, TEST_D1)).ok,
    ).toBe(false);
    expect(await listPendingHouseholdInvitations("home", TEST_D1)).toHaveLength(
      1,
    );
  });

  it("使用済みの招待は無効化できない（参加したメンバーの記録を残す）", async () => {
    const { token } = await issueInvitation();
    const [{ id }] = await listPendingHouseholdInvitations("home", TEST_D1);
    await acceptHouseholdInvitation(token, "guest", TEST_D1);

    expect(
      (await revokeHouseholdInvitation("home", "owner", id, TEST_D1)).ok,
    ).toBe(false);
  });
});

describe("acceptHouseholdInvitation", () => {
  it("招待されたユーザーは家にメンバーとして参加できる", async () => {
    const { token } = await issueInvitation();
    expect(
      await getHouseholdInvitationPreview(token, "guest", TEST_D1),
    ).toMatchObject({
      status: "valid",
      householdName: "わが家",
      createdByName: "オーナー",
      createdByIconMediaAssetId: null,
    });

    expect(await acceptHouseholdInvitation(token, "guest", TEST_D1)).toEqual({
      ok: true,
      householdId: "home",
    });
    const [member] = await db
      .select()
      .from(householdMembers)
      .where(eq(householdMembers.userId, "guest"));
    expect(member.role).toBe("member");

    const [invitation] = await db.select().from(householdInvitations);
    expect(invitation.acceptedByUserId).toBe("guest");
    expect(invitation.acceptedAt).not.toBeNull();
  });

  it("招待した人のアイコンを設定していれば、招待のページに表示するアイコンの ID を返す", async () => {
    await db.insert(mediaAssets).values({
      id: "owner-icon",
      catId: null,
      uploadedByUserId: "owner",
      recordType: "user_icon",
      recordId: "owner",
      objectKey: "user_icon/owner-icon",
      mimeType: "image/jpeg",
    });
    await db
      .update(users)
      .set({ iconMediaAssetId: "owner-icon" })
      .where(eq(users.id, "owner"));
    const { token } = await issueInvitation();

    expect(
      await getHouseholdInvitationPreview(token, "guest", TEST_D1),
    ).toMatchObject({
      status: "valid",
      createdByIconMediaAssetId: "owner-icon",
    });
  });

  it("招待の使用済み化とメンバーの追加は、1 つの batch（トランザクション）で行う", async () => {
    const { token } = await issueInvitation();
    const batch = vi.spyOn(db, "batch");

    await acceptHouseholdInvitation(token, "guest", TEST_D1);
    expect(batch).toHaveBeenCalledTimes(1);
    expect(batch.mock.calls[0][0]).toHaveLength(2);
    expect(await getMemberIds()).toEqual(["guest", "member", "owner"]);
  });

  it("1 つの招待で参加できるのは 1 人だけ", async () => {
    const { token } = await issueInvitation();
    await acceptHouseholdInvitation(token, "guest", TEST_D1);

    expect(
      await getHouseholdInvitationPreview(token, "another-guest", TEST_D1),
    ).toEqual({ status: "invalid" });
    expect(
      (await acceptHouseholdInvitation(token, "another-guest", TEST_D1)).ok,
    ).toBe(false);
    expect(await getMemberIds()).toEqual(["guest", "member", "owner"]);
  });

  it("同時に参加しようとしても、参加できるのは 1 人だけ", async () => {
    const { token } = await issueInvitation();
    const results = await Promise.all([
      acceptHouseholdInvitation(token, "guest", TEST_D1),
      acceptHouseholdInvitation(token, "another-guest", TEST_D1),
    ]);

    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(await getMemberIds()).toHaveLength(3);
  });

  it("すでにメンバーのユーザーが開いても、招待は使用済みにならない", async () => {
    const { token } = await issueInvitation();
    expect(
      await getHouseholdInvitationPreview(token, "owner", TEST_D1),
    ).toEqual({
      status: "member",
      householdId: "home",
      householdName: "わが家",
    });
    expect((await acceptHouseholdInvitation(token, "owner", TEST_D1)).ok).toBe(
      false,
    );

    expect(await acceptHouseholdInvitation(token, "guest", TEST_D1)).toEqual({
      ok: true,
      householdId: "home",
    });
  });

  // 参加・脱退・開き直しが同じ 1 秒の中で起きても、参加の処理ごとの ID で判定するため参加し直せない
  it("参加したあとに家から抜けた・外されたユーザーは、同じ招待で参加し直せない", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-10-01T00:00:00Z"));
    const left = await issueInvitation();
    await acceptHouseholdInvitation(left.token, "guest", TEST_D1);
    await leaveHousehold("home", "guest", TEST_D1);
    const removed = await issueInvitation();
    await acceptHouseholdInvitation(removed.token, "another-guest", TEST_D1);
    await removeHouseholdMember("home", "owner", "another-guest", TEST_D1);

    for (const [token, userId] of [
      [left.token, "guest"],
      [removed.token, "another-guest"],
    ]) {
      expect(
        await getHouseholdInvitationPreview(token, userId, TEST_D1),
      ).toEqual({
        status: "invalid",
      });
      expect((await acceptHouseholdInvitation(token, userId, TEST_D1)).ok).toBe(
        false,
      );
    }
    expect(await getMemberIds()).toEqual(["member", "owner"]);
  });

  it("期限切れの招待では参加できない", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-10-01T00:00:00Z"));
    const { token, expiresAt } = await issueInvitation();

    vi.setSystemTime(expiresAt);
    expect(
      await getHouseholdInvitationPreview(token, "guest", TEST_D1),
    ).toEqual({
      status: "invalid",
    });
    expect((await acceptHouseholdInvitation(token, "guest", TEST_D1)).ok).toBe(
      false,
    );
  });

  it("存在しないトークンでは参加できない", async () => {
    expect(
      await getHouseholdInvitationPreview("unknown", "guest", TEST_D1),
    ).toEqual({
      status: "invalid",
    });
    expect(
      (await acceptHouseholdInvitation("unknown", "guest", TEST_D1)).ok,
    ).toBe(false);
  });
});
