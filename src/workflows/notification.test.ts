// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

// `cloudflare:workers` は Workers の中でだけ使えるモジュールなので、基底クラスだけの代わりを渡す
vi.mock("cloudflare:workers", () => ({
  WorkflowEntrypoint: class {
    constructor(
      readonly ctx: unknown,
      readonly env: unknown,
    ) {}
  },
}));
const mocks = vi.hoisted(() => ({
  generateNotifications: vi.fn(),
  listUnpushedNotifications: vi.fn(),
  listEmailRecipients: vi.fn(),
  sendNotificationEmail: vi.fn(),
  sendTestEmail: vi.fn(),
}));
vi.mock("@/features/notifications/application/generate", () => ({
  generateNotifications: mocks.generateNotifications,
}));
vi.mock("@/features/push/infrastructure/queries", () => ({
  listUnpushedNotifications: mocks.listUnpushedNotifications,
  listPushSubscriptions: async () => [],
  listCatAccessesOfSubscribers: async () => [],
  listHouseholdAccessesOfSubscribers: async () => [],
  listPushDeliveries: async () => [],
  markNotificationsPushed: vi.fn(),
}));
vi.mock("@/features/push/infrastructure/sendTestPush", () => ({
  listPushTestTargets: async () => [],
  sendTestPush: vi.fn(),
}));
vi.mock("@/features/email-notifications/application/sendEmails", () => ({
  listEmailRecipients: mocks.listEmailRecipients,
  sendNotificationEmail: mocks.sendNotificationEmail,
  sendTestEmail: mocks.sendTestEmail,
}));

const { NotificationWorkflow } = await import("./notification");

const VAPID = {
  VAPID_SUBJECT: "mailto:admin@example.com",
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: "public",
  VAPID_PRIVATE_KEY: "private",
};
const EMAIL = {
  EMAIL: { send: vi.fn() },
  APP_ORIGIN: "https://canshi.example",
  NOTIFICATION_EMAIL_FROM: "noreply@canshi.example",
  EMAIL_UNSUBSCRIBE_SECRET: "test-email-unsubscribe-secret-0123456789",
};

/** ステップをその場で 1 回だけ実行する、`WorkflowStep` の代わり */
const step = {
  do: async (_name: string, ...args: unknown[]) =>
    (args.at(-1) as () => Promise<unknown>)(),
};

function run(env: Record<string, unknown>) {
  // biome-ignore lint/suspicious/noExplicitAny: 実行に使うものだけを持つ代わりを渡す
  const workflow = new (NotificationWorkflow as any)({}, { DB: {}, ...env });
  return workflow.run({ timestamp: new Date(), payload: {} }, step);
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  mocks.listUnpushedNotifications.mockResolvedValue([]);
  mocks.listEmailRecipients.mockResolvedValue({
    userIds: ["user-1", "user-2"],
    testUserIds: ["user-3"],
  });
  mocks.sendNotificationEmail.mockResolvedValue("sent");
  mocks.sendTestEmail.mockResolvedValue("sent");
});

function emailedUserIds() {
  return [
    ...mocks.sendNotificationEmail.mock.calls,
    ...mocks.sendTestEmail.mock.calls,
  ].map(([userId]) => userId);
}

describe("NotificationWorkflow のメール", () => {
  it("VAPID 鍵がない環境でも、お知らせとテストメールを送る", async () => {
    await run(EMAIL);

    expect(mocks.listUnpushedNotifications).not.toHaveBeenCalled();
    expect(emailedUserIds()).toEqual(["user-1", "user-2", "user-3"]);
  });

  it("メールの設定がない環境では、Push だけを送る", async () => {
    await run(VAPID);

    expect(mocks.listUnpushedNotifications).toHaveBeenCalled();
    expect(mocks.listEmailRecipients).not.toHaveBeenCalled();
  });

  it("Push が失敗してもメールを送り、実行は失敗として終える", async () => {
    mocks.listUnpushedNotifications.mockRejectedValue(new Error("D1_ERROR"));

    await expect(run({ ...VAPID, ...EMAIL })).rejects.toThrow("D1_ERROR");

    expect(emailedUserIds()).toEqual(["user-1", "user-2", "user-3"]);
  });

  it("1 人への送信の処理が失敗しても、ほかのユーザーに送る", async () => {
    mocks.sendNotificationEmail.mockRejectedValueOnce(new Error("D1_ERROR"));

    await run(EMAIL);

    expect(emailedUserIds()).toEqual(["user-1", "user-2", "user-3"]);
  });

  it("どの宛先にも送れない状態になったら、残りのユーザーに送らない", async () => {
    mocks.sendNotificationEmail.mockResolvedValueOnce("blocked");

    await run(EMAIL);

    expect(emailedUserIds()).toEqual(["user-1"]);
  });
});
