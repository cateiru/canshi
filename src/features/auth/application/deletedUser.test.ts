// @vitest-environment node
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiTokens, householdMembers, sessions, users } from "@/db/schema";
import { createTestDb, TEST_D1, type TestDb } from "@/db/testing/testDb";
import { hashApiToken } from "@/features/api/domain/apiToken";
import { findApiTokenAccess } from "@/features/api/infrastructure/queries";
import { insertHouseholds } from "@/features/graphql/testing/fixtures";
import {
  acceptHouseholdInvitation,
  createHouseholdInvitation,
} from "@/features/households/application/invitations";
import { hashEmail } from "../domain/emailHash";
import { createSession, getSessionUser } from "../infrastructure/sessions";
import { getUserById } from "../infrastructure/users";
import { loginWithEmail } from "./login";

/*
 * アカウントを削除したユーザー（`users.deleted_at`）の行は、記録の履歴に名前を残すために残る。
 * 認証を通った後のリクエストが、削除と同時にセッションやトークンの行を作っても、使えないことを確かめる
 */

vi.mock("@/db/client", () => import("@/db/testing/testDb"));

const SALT = "test-salt-0123456789";

let db: TestDb;

beforeEach(async () => {
  ({ db } = await createTestDb());
  await insertHouseholds(db);
});

const markDeleted = (values: Partial<typeof users.$inferInsert> = {}) =>
  db
    .update(users)
    .set({ deletedAt: new Date(), ...values })
    .where(eq(users.id, "user-1"));

describe("アカウントを削除したユーザー", () => {
  it("残っていたセッション・API トークンは使えない", async () => {
    const { token } = await createSession("user-1", undefined, TEST_D1);
    await db.insert(apiTokens).values({
      userId: "user-1",
      name: "トークン",
      tokenHash: await hashApiToken("token"),
      tokenHint: "oken",
    } as typeof apiTokens.$inferInsert);
    expect(await getSessionUser(token, TEST_D1)).not.toBeNull();
    expect(await findApiTokenAccess("token", TEST_D1)).not.toBeNull();

    await markDeleted();

    expect(await getSessionUser(token, TEST_D1)).toBeNull();
    expect(await findApiTokenAccess("token", TEST_D1)).toBeNull();
    expect(await getUserById("user-1", TEST_D1)).toBeNull();
  });

  it("ハッシュが残っていても、ログインで元に戻らず、別のユーザーになる", async () => {
    await markDeleted({
      email: null,
      emailHash: hashEmail("user-1@example.com", SALT),
    });

    const { userId, isNewUser } = await loginWithEmail(
      "user-1@example.com",
      { DB: TEST_D1, EMAIL_HASH_SALT: SALT },
      null,
    );

    expect(isNewUser).toBe(true);
    expect(userId).not.toBe("user-1");
    expect(await db.select().from(sessions)).toMatchObject([{ userId }]);
  });

  it("招待で家に入らない", async () => {
    const invitation = await createHouseholdInvitation(
      "house-2",
      "user-2",
      TEST_D1,
    );
    await markDeleted();

    const result = await acceptHouseholdInvitation(
      (invitation as { token: string }).token,
      "user-1",
      TEST_D1,
    );

    expect(result.ok).toBe(false);
    const members = await db
      .select()
      .from(householdMembers)
      .where(eq(householdMembers.householdId, "house-2"));
    expect(members.map(({ userId }) => userId)).toEqual(["user-2"]);
  });
});
