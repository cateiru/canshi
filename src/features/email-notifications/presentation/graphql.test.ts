// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emailSubscriptions, type User } from "@/db/schema";
import { createTestDb, type TestDb } from "@/db/testing/testDb";
import {
  errorCodeOf,
  executeGraphql,
} from "@/features/graphql/testing/executeGraphql";
import { insertHouseholds } from "@/features/graphql/testing/fixtures";

vi.mock("@/db/client", () => import("@/db/testing/testDb"));

let db: TestDb;
let admin: User;
let member: User;

beforeEach(async () => {
  vi.useFakeTimers({
    toFake: ["Date"],
    now: new Date("2026-12-24T10:00:30Z"),
  });
  ({ db } = await createTestDb());
  const { user } = await insertHouseholds(db);
  // メールでの通知は、まだ管理者だけが使える（`canUseEmailNotifications`）
  admin = { ...user, role: "admin" };
  member = { ...user, role: "member" };
});
afterEach(() => {
  vi.useRealTimers();
});

const SETTINGS = "emailNotificationSettings { isEnabled isSendable }";
const set = (user: User, isEnabled: boolean) =>
  executeGraphql(
    user,
    `mutation ($isEnabled: Boolean!) {
      setEmailNotificationEnabled(isEnabled: $isEnabled) { viewer { ${SETTINGS} } }
    }`,
    { isEnabled },
  );
const REQUEST_TEST = "mutation { requestTestEmail { scheduledAt } }";

describe("メールでの通知の設定", () => {
  it("オン・オフを変えられる", async () => {
    for (const isEnabled of [true, true, false]) {
      const { data } = await set(admin, isEnabled);
      expect(data.setEmailNotificationEnabled.viewer).toEqual({
        emailNotificationSettings: { isEnabled, isSendable: false },
      });
      expect(await db.select().from(emailSubscriptions)).toHaveLength(
        isEnabled ? 1 : 0,
      );
    }
  });

  it("メールを送れる環境かどうかを返す", async () => {
    const { data } = await executeGraphql(
      admin,
      `{ viewer { ${SETTINGS} } }`,
      {},
      {
        env: {
          EMAIL: {} as SendEmail,
          APP_ORIGIN: "https://canshi.test",
          NOTIFICATION_EMAIL_FROM: "test@canshi.test",
          EMAIL_UNSUBSCRIBE_SECRET: "x".repeat(64),
        },
      },
    );
    expect(data.viewer.emailNotificationSettings.isSendable).toBe(true);
  });

  it("テストメールを予約する。オフのときと、集中したときは断る", async () => {
    const off = await executeGraphql(admin, REQUEST_TEST);
    expect(errorCodeOf(off)).toBe("CONFLICT");
    expect(off.errors?.[0].message).toBe(
      "メールでの通知がオフになっています。ページを読み込み直して、オンにしてください",
    );

    await set(admin, true);
    const { data } = await executeGraphql(admin, REQUEST_TEST);
    expect(data.requestTestEmail).toEqual({
      scheduledAt: "2026-12-24T10:15:00.000Z",
    });
    expect(await db.select().from(emailSubscriptions)).toMatchObject([
      { testRequestedAt: new Date("2026-12-24T10:00:30Z") },
    ]);

    const limit = vi.fn(async () => ({ success: false }));
    const limited = await executeGraphql(admin, REQUEST_TEST, undefined, {
      env: { ACTION_RATE_LIMITER: { limit } },
    });
    expect(errorCodeOf(limited)).toBe("RATE_LIMITED");
  });

  it("使えない権限のユーザーには設定を見せず、変えさせない", async () => {
    const { data } = await executeGraphql(member, `{ viewer { ${SETTINGS} } }`);
    expect(data.viewer).toEqual({ emailNotificationSettings: null });

    for (const result of [
      await set(member, true),
      await executeGraphql(member, REQUEST_TEST),
    ]) {
      expect(errorCodeOf(result)).toBe("FORBIDDEN");
      expect(result.errors?.[0].message).toBe("メールでの通知はまだ使えません");
    }
    expect(await db.select().from(emailSubscriptions)).toEqual([]);
  });
});
