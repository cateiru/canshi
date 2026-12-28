// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pushSubscriptions, type User } from "@/db/schema";
import { createTestDb, type TestDb } from "@/db/testing/testDb";
import {
  errorCodeOf,
  executeGraphql,
} from "@/features/graphql/testing/executeGraphql";
import { insertHouseholds } from "@/features/graphql/testing/fixtures";

vi.mock("@/db/client", () => import("@/db/testing/testDb"));

let db: TestDb;
let user: User;

beforeEach(async () => {
  vi.useFakeTimers({
    toFake: ["Date"],
    now: new Date("2026-12-24T10:00:30Z"),
  });
  ({ db } = await createTestDb());
  ({ user } = await insertHouseholds(db));
});
afterEach(() => {
  vi.useRealTimers();
});

const KEYS = {
  endpoint: "https://push.example.com/1",
  p256dh: "key",
  auth: "secret",
};
const OTHERS = {
  ...KEYS,
  endpoint: "https://push.example.com/others",
  userId: "user-2",
};
const limited = {
  env: {
    ACTION_RATE_LIMITER: { limit: async () => ({ success: false }) },
  },
};

const subscribe = (input: object, options = {}) =>
  executeGraphql(
    user,
    `mutation ($input: SubscribeToPushInput!) {
      subscribeToPush(input: $input) { viewer { id } }
    }`,
    { input },
    options,
  );
const unsubscribe = (endpoint: string) =>
  executeGraphql(
    user,
    "mutation ($endpoint: String!) { unsubscribeFromPush(endpoint: $endpoint) }",
    { endpoint },
  );
const requestTest = (endpoint: string, options = {}) =>
  executeGraphql(
    user,
    "mutation ($endpoint: String!) { requestTestPush(endpoint: $endpoint) { scheduledAt } }",
    { endpoint },
    options,
  );

describe("プッシュ通知の購読", () => {
  it("ログイン中のユーザーの購読として登録し、解除する", async () => {
    const { data } = await subscribe({ ...KEYS, userAgent: "Test" });
    expect(data.subscribeToPush).toEqual({ viewer: { id: "user-1" } });
    expect(await db.select().from(pushSubscriptions)).toMatchObject([
      { ...KEYS, userId: "user-1", userAgent: "Test" },
    ]);

    // 登録がなくなっていても、エラーにしない
    for (let count = 0; count < 2; count++) {
      expect((await unsubscribe(KEYS.endpoint)).data).toEqual({
        unsubscribeFromPush: KEYS.endpoint,
      });
    }
    expect(await db.select().from(pushSubscriptions)).toEqual([]);
  });

  it("画面と同じ文言のエラーを返す", async () => {
    const invalid = await subscribe({ ...KEYS, endpoint: "x", auth: "" });
    const message = "購読情報が正しくありません";
    expect(errorCodeOf(invalid)).toBe("BAD_USER_INPUT");
    expect(invalid.errors?.[0]).toMatchObject({
      message,
      extensions: { fieldErrors: { endpoint: [message], auth: [message] } },
    });
    expect(errorCodeOf(await subscribe(KEYS, limited))).toBe("RATE_LIMITED");
    expect(await db.select().from(pushSubscriptions)).toEqual([]);
  });

  it("テスト通知を予約する。登録がないときと、集中したときは断る", async () => {
    await subscribe(KEYS);
    expect((await requestTest(KEYS.endpoint)).data.requestTestPush).toEqual({
      scheduledAt: "2026-12-24T10:15:00.000Z",
    });
    expect(errorCodeOf(await requestTest(KEYS.endpoint, limited))).toBe(
      "RATE_LIMITED",
    );

    await db.insert(pushSubscriptions).values(OTHERS);
    const other = await requestTest(OTHERS.endpoint);
    expect(errorCodeOf(other)).toBe("CONFLICT");
    expect(other.errors?.[0].message).toBe(
      "この端末の通知の登録が見つかりませんでした。通知を一度オフにしてから、もう一度オンにしてください",
    );
  });

  it("ほかのユーザーの購読は解除しない", async () => {
    await db.insert(pushSubscriptions).values(OTHERS);
    await unsubscribe(OTHERS.endpoint);
    expect(await db.select().from(pushSubscriptions)).toHaveLength(1);
  });
});
