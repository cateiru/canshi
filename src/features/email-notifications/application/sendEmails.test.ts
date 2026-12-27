// @vitest-environment node

import { and, eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/sql-js";
import { migrate } from "drizzle-orm/sql-js/migrator";
import initSqlJs from "sql.js";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import type { getDb } from "@/db/client";
import {
  announcements,
  cats,
  emailDeliveries,
  emailSends,
  emailSubscriptions,
  householdMembers,
  households,
  type NewNotification,
  notifications,
  users,
} from "@/db/schema";
import { TEST_D1 } from "@/db/testing/testDb";
import { MAX_EMAILS_PER_DAY } from "../domain/defaults";
import type { EmailConfig } from "../infrastructure/emailSender";
import { verifyUnsubscribeToken } from "../infrastructure/unsubscribeToken";

// sql.js は D1 と同じ SQLite 方言のテスト用スタブ
let db: ReturnType<typeof getDb>;
vi.mock("@/db/client", () => ({
  getDb: () => db,
}));

const { listEmailRecipients, sendNotificationEmail, sendTestEmail } =
  await import("./sendEmails");

const NOW = new Date("2026-12-20T09:00:00Z");
const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;

function before(ms: number): Date {
  return new Date(NOW.getTime() - ms);
}

const send =
  vi.fn<(message: EmailMessageBuilder) => Promise<EmailSendResult>>();
const config: EmailConfig = {
  binding: { send } as unknown as SendEmail,
  from: "noreply@canshi.example",
  origin: "https://canshi.example",
  unsubscribeSecret: "test-email-unsubscribe-secret-0123456789",
};

/** `List-Unsubscribe` の URL のトークンで、メールを止められるユーザーの ID */
async function unsubscribableUserId({ headers }: EmailMessageBuilder) {
  const token = headers?.["List-Unsubscribe"]?.match(
    /^<https:\/\/canshi\.example\/unsubscribe\/([^/]+)\/one-click>$/,
  )?.[1];
  return token
    ? await verifyUnsubscribeToken(token, config.unsubscribeSecret)
    : null;
}

/** Email Service が断ったときの例外 */
function emailError(code: string) {
  return Object.assign(new Error(`rejected: mother@example.com`), { code });
}

beforeAll(async () => {
  const SQL = await initSqlJs();
  const raw = drizzle(new SQL.Database());
  await migrate(raw, { migrationsFolder: "./drizzle" });
  db = raw as unknown as ReturnType<typeof getDb>;
  // sql.js は `db.batch`（D1 専用）を持たないため、D1 と同じく 1 つのトランザクションで順に実行して補う
  let queue: Promise<unknown> = Promise.resolve();
  // biome-ignore lint/suspicious/noExplicitAny: テスト用に D1 の batch を簡易実装する
  (db as any).batch = (statements: PromiseLike<unknown>[]) => {
    const result = queue.then(async () => {
      raw.run(sql`BEGIN`);
      try {
        const results: unknown[] = [];
        for (const statement of statements) {
          results.push(await statement);
        }
        raw.run(sql`COMMIT`);
        return results;
      } catch (error) {
        raw.run(sql`ROLLBACK`);
        throw error;
      }
    });
    queue = result.catch(() => {});
    return result;
  };
  // メールでの通知は、公開するまで管理者だけが使える（`../domain/availability.ts`）
  await db.insert(users).values([
    { id: "mother", name: "母", email: "mother@example.com", role: "admin" },
    { id: "father", name: "父", email: "father@example.com", role: "admin" },
    {
      id: "neighbor",
      name: "隣の人",
      email: "neighbor@example.com",
      role: "admin",
    },
    // 0069 より前に作られ、まだログインし直していないユーザー
    { id: "no-email", name: "以前の人", role: "admin" },
    // メールでの通知を使えない権限のユーザー
    { id: "member", name: "家族", email: "member@example.com" },
  ]);
  await db.insert(households).values([
    { id: "home", name: "わが家" },
    { id: "next-door", name: "隣の家" },
  ]);
  await db.insert(householdMembers).values([
    { householdId: "home", userId: "mother" },
    { householdId: "home", userId: "father" },
    { householdId: "home", userId: "no-email" },
    { householdId: "home", userId: "member" },
    { householdId: "next-door", userId: "neighbor" },
  ]);
  await db.insert(cats).values([
    { id: "tama", name: "たま", sex: "female", householdId: "home" },
    { id: "kuro", name: "クロ", sex: "male", householdId: "next-door" },
  ]);
});

beforeEach(async () => {
  vi.restoreAllMocks();
  send.mockReset();
  send.mockResolvedValue({ messageId: "message-1" });
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  await db.delete(emailDeliveries);
  await db.delete(emailSends);
  await db.delete(emailSubscriptions);
  await db.delete(notifications);
});

async function subscribe(
  userId: string,
  values: Partial<typeof emailSubscriptions.$inferInsert> = {},
) {
  await db
    .insert(emailSubscriptions)
    .values({ userId, createdAt: before(72 * HOUR_MS), ...values });
}

async function notify(id: string, values: Partial<NewNotification> = {}) {
  await db.insert(notifications).values({
    id,
    catId: values.householdId || values.userId || values.catId ? null : "tama",
    kind: "weight_measurement",
    dedupeKey: id,
    title: `${id} の見出し`,
    body: `${id} の本文`,
    url: `/cats/${id}`,
    dueAt: before(MINUTE_MS),
    createdAt: before(MINUTE_MS),
    ...values,
  });
}

async function deliveredIds(userId: string) {
  const rows = await db
    .select({ id: emailDeliveries.notificationId })
    .from(emailDeliveries)
    .where(eq(emailDeliveries.userId, userId));
  return rows.map(({ id }) => id).sort();
}

describe("listEmailRecipients", () => {
  it("メールをオンにした、お知らせを見られるユーザーだけを選ぶ", async () => {
    await subscribe("mother");
    await subscribe("neighbor");
    await subscribe("no-email");
    // father は家のメンバーだが、メールをオンにしていない
    await notify("cat-notification");

    expect((await listEmailRecipients(NOW, TEST_D1)).userIds).toEqual([
      "mother",
    ]);
  });

  it("メールでの通知を使えない権限のユーザーは、オンにしていても選ばない", async () => {
    await subscribe("mother");
    await subscribe("member", { testRequestedAt: before(MINUTE_MS) });
    await notify("cat-notification");

    expect(await listEmailRecipients(NOW, TEST_D1)).toEqual({
      userIds: ["mother"],
      testUserIds: [],
    });
  });

  it("家についての通知は家のメンバーに、ユーザーについての通知は本人だけに送る", async () => {
    await subscribe("mother");
    await subscribe("father");
    await subscribe("neighbor");
    await notify("for-home", { householdId: "home" });
    expect((await listEmailRecipients(NOW, TEST_D1)).userIds).toEqual([
      "father",
      "mother",
    ]);

    await db.delete(notifications);
    await notify("for-father", { userId: "father" });
    expect((await listEmailRecipients(NOW, TEST_D1)).userIds).toEqual([
      "father",
    ]);
  });

  it("メールをオンにする前・24 時間より前のお知らせと、対応済みのお知らせは送らない", async () => {
    await subscribe("mother", { createdAt: before(HOUR_MS) });
    await notify("before-subscription", { createdAt: before(2 * HOUR_MS) });
    await notify("done", { status: "done" });
    await notify("dismissed", { status: "dismissed" });
    await subscribe("father");
    await notify("too-old", { createdAt: before(25 * HOUR_MS) });
    await db
      .insert(emailDeliveries)
      .values({ notificationId: "before-subscription", userId: "father" });

    expect((await listEmailRecipients(NOW, TEST_D1)).userIds).toEqual([]);
  });

  it("延期したお知らせは、期日が来てから送る", async () => {
    await subscribe("mother");
    await notify("snoozed", {
      status: "snoozed",
      createdAt: before(48 * HOUR_MS),
      snoozedUntil: new Date(NOW.getTime() + MINUTE_MS),
    });
    expect((await listEmailRecipients(NOW, TEST_D1)).userIds).toEqual([]);

    await db.update(notifications).set({ snoozedUntil: before(0) });
    expect((await listEmailRecipients(NOW, TEST_D1)).userIds).toEqual([
      "mother",
    ]);
  });

  it("運営からのお知らせは、メールで送ると選んだものだけを送る", async () => {
    await subscribe("mother");
    await db.insert(announcements).values([
      { id: "a-push", title: "", body: "", sendsPush: true, sendsEmail: false },
      { id: "a-mail", title: "", body: "", sendsPush: false, sendsEmail: true },
    ]);
    await notify("push-only", {
      userId: "mother",
      kind: "announcement",
      referenceId: "a-push",
    });
    expect((await listEmailRecipients(NOW, TEST_D1)).userIds).toEqual([]);

    await notify("by-mail", {
      userId: "mother",
      kind: "announcement",
      referenceId: "a-mail",
    });
    expect((await listEmailRecipients(NOW, TEST_D1)).userIds).toEqual([
      "mother",
    ]);
    expect(await sendNotificationEmail("mother", NOW, config, TEST_D1)).toBe(
      "sent",
    );
    expect(await deliveredIds("mother")).toEqual(["by-mail"]);
  });

  it("お知らせがなくても、テストメールを予約したユーザーを返す。期限の切れた予約は除く", async () => {
    await subscribe("mother", { testRequestedAt: before(MINUTE_MS) });
    await subscribe("father", { testRequestedAt: before(25 * HOUR_MS) });

    expect(await listEmailRecipients(NOW, TEST_D1)).toEqual({
      userIds: [],
      testUserIds: ["mother"],
    });
  });
});

describe("sendNotificationEmail", () => {
  it("まだ送っていないお知らせを 1 通にまとめて送り、次の実行では送らない", async () => {
    await subscribe("mother");
    await notify("first", { dueAt: before(2 * MINUTE_MS) });
    await notify("second");

    expect(await sendNotificationEmail("mother", NOW, config, TEST_D1)).toBe(
      "sent",
    );

    expect(send).toHaveBeenCalledTimes(1);
    const [message] = send.mock.calls[0];
    expect(message.to).toBe("mother@example.com");
    expect(message.from).toEqual({
      name: "CANSHI",
      email: "noreply@canshi.example",
    });
    expect(message.subject).toBe("first の見出し ほか1件のお知らせ");
    expect(message.text).toContain("https://canshi.example/cats/second");
    // HTML を表示するメールアプリには、テキストと同じ内容を HTML でも送る
    expect(message.html).toContain("新しいお知らせが2件あります");
    expect(message.html).toContain('href="https://canshi.example/cats/second"');
    expect(message.headers).toEqual({
      "Auto-Submitted": "auto-generated",
      "List-Unsubscribe": expect.any(String),
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    });
    expect(await unsubscribableUserId(message)).toBe("mother");
    expect(await deliveredIds("mother")).toEqual(["first", "second"]);

    expect(await sendNotificationEmail("mother", NOW, config, TEST_D1)).toBe(
      "skipped",
    );
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("スケジュール実行が重なっても、同じお知らせを二重に送らない", async () => {
    await subscribe("mother");
    await notify("first");

    const outcomes = await Promise.all([
      sendNotificationEmail("mother", NOW, config, TEST_D1),
      sendNotificationEmail("mother", NOW, config, TEST_D1),
    ]);

    expect(outcomes.sort()).toEqual(["sent", "skipped"]);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("選んだ後に家から外れた・メールをオフにしたユーザーには送らない", async () => {
    await subscribe("mother");
    await subscribe("father");
    await notify("first");
    await db
      .delete(emailSubscriptions)
      .where(eq(emailSubscriptions.userId, "mother"));
    const isFatherAtHome = and(
      eq(householdMembers.householdId, "home"),
      eq(householdMembers.userId, "father"),
    );
    await db.delete(householdMembers).where(isFatherAtHome);

    expect(await sendNotificationEmail("mother", NOW, config, TEST_D1)).toBe(
      "skipped",
    );
    expect(await sendNotificationEmail("father", NOW, config, TEST_D1)).toBe(
      "skipped",
    );

    expect(send).not.toHaveBeenCalled();
    await db
      .insert(householdMembers)
      .values({ householdId: "home", userId: "father" });
  });

  it("一時的な失敗では記録を残さず、次の実行で送り直す", async () => {
    await subscribe("mother");
    await notify("first");
    send.mockRejectedValueOnce(emailError("E_INTERNAL_SERVER_ERROR"));

    expect(await sendNotificationEmail("mother", NOW, config, TEST_D1)).toBe(
      "failed",
    );
    expect(await deliveredIds("mother")).toEqual([]);

    expect(await sendNotificationEmail("mother", NOW, config, TEST_D1)).toBe(
      "sent",
    );
  });

  it("送信の上限に達したら、残りのユーザーに送らないよう blocked を返す", async () => {
    await subscribe("mother");
    await notify("first");
    send.mockRejectedValueOnce(emailError("E_DAILY_LIMIT_EXCEEDED"));

    expect(await sendNotificationEmail("mother", NOW, config, TEST_D1)).toBe(
      "blocked",
    );
    expect(await deliveredIds("mother")).toEqual([]);
  });

  it("送信が止められている宛先には、送り直さない", async () => {
    await subscribe("mother");
    await notify("first");
    send.mockRejectedValueOnce(emailError("E_RECIPIENT_SUPPRESSED"));

    expect(await sendNotificationEmail("mother", NOW, config, TEST_D1)).toBe(
      "failed",
    );

    expect(await deliveredIds("mother")).toEqual(["first"]);
  });

  it("受け付けられたか分からない例外では、二重に送らないよう送り直さない", async () => {
    await subscribe("mother");
    await notify("first");
    send.mockRejectedValueOnce(new Error("Network connection lost"));

    await expect(
      sendNotificationEmail("mother", NOW, config, TEST_D1),
    ).rejects.toThrow("Network connection lost");

    expect(await deliveredIds("mother")).toEqual(["first"]);
  });

  it("宛先のメールアドレスをログに残さない", async () => {
    await subscribe("mother");
    await notify("first");
    send.mockRejectedValueOnce(emailError("E_VALIDATION_ERROR"));

    await sendNotificationEmail("mother", NOW, config, TEST_D1);

    const logged = JSON.stringify([
      vi.mocked(console.error).mock.calls,
      vi.mocked(console.warn).mock.calls,
    ]);
    expect(logged).toContain("E_VALIDATION_ERROR");
    expect(logged).not.toContain("mother@example.com");
  });
});

describe("sendTestEmail", () => {
  async function testRequestedAt(userId: string) {
    const [row] = await db
      .select({ testRequestedAt: emailSubscriptions.testRequestedAt })
      .from(emailSubscriptions)
      .where(eq(emailSubscriptions.userId, userId));
    return row.testRequestedAt;
  }

  it("予約されたテストメールを 1 回だけ送る", async () => {
    await subscribe("mother", { testRequestedAt: before(MINUTE_MS) });

    expect(await sendTestEmail("mother", NOW, config, TEST_D1)).toBe("sent");
    expect(await sendTestEmail("mother", NOW, config, TEST_D1)).toBe("skipped");

    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][0]).toMatchObject({
      to: "mother@example.com",
      subject: "テストメール",
      text: expect.stringContaining("このメールアドレスにこのように届きます"),
      html: expect.stringContaining("このメールアドレスにこのように届きます"),
    });
    expect(await testRequestedAt("mother")).toBeNull();
  });

  it("一時的な失敗では予約を戻し、次の実行で送り直す", async () => {
    const requestedAt = before(MINUTE_MS);
    await subscribe("mother", { testRequestedAt: requestedAt });
    send.mockRejectedValueOnce(emailError("E_RATE_LIMIT_EXCEEDED"));

    expect(await sendTestEmail("mother", NOW, config, TEST_D1)).toBe("blocked");

    expect(await testRequestedAt("mother")).toEqual(requestedAt);
  });

  it("送信が止められている宛先では、予約を消す", async () => {
    await subscribe("mother", { testRequestedAt: before(MINUTE_MS) });
    send.mockRejectedValueOnce(emailError("E_RECIPIENT_SUPPRESSED"));

    expect(await sendTestEmail("mother", NOW, config, TEST_D1)).toBe("failed");

    expect(await testRequestedAt("mother")).toBeNull();
  });
});

describe("1 日に送る上限", () => {
  async function fillSends(count: number, createdAt: Date) {
    await db
      .insert(emailSends)
      .values(Array.from({ length: count }, () => ({ createdAt })));
  }

  it("テストメールも含めて上限まで送ったら、送らずに次の実行へ残す", async () => {
    const requestedAt = before(MINUTE_MS);
    await subscribe("mother", { testRequestedAt: requestedAt });
    await notify("first");
    await fillSends(MAX_EMAILS_PER_DAY - 1, before(HOUR_MS));

    // 最後の 1 通の枠をテストメールが使う
    expect(await sendTestEmail("mother", NOW, config, TEST_D1)).toBe("sent");
    expect(await sendNotificationEmail("mother", NOW, config, TEST_D1)).toBe(
      "blocked",
    );

    expect(send).toHaveBeenCalledTimes(1);
    expect(await deliveredIds("mother")).toEqual([]);
  });

  it("送った後に通知を延期しても、送った数は減らない", async () => {
    await subscribe("mother");
    await notify("first");
    await sendNotificationEmail("mother", NOW, config, TEST_D1);

    await db.delete(emailDeliveries);

    expect(await db.$count(emailSends)).toBe(1);
  });

  it("受け付けられなかったメールと、24 時間より前のメールは数えない", async () => {
    await subscribe("mother");
    await notify("first");
    await fillSends(MAX_EMAILS_PER_DAY, before(25 * HOUR_MS));
    send.mockRejectedValueOnce(emailError("E_INTERNAL_SERVER_ERROR"));

    expect(await sendNotificationEmail("mother", NOW, config, TEST_D1)).toBe(
      "failed",
    );
    expect(await db.$count(emailSends)).toBe(MAX_EMAILS_PER_DAY);

    await listEmailRecipients(NOW, TEST_D1);
    expect(await db.$count(emailSends)).toBe(0);
  });
});

describe("送る前の D1 の失敗", () => {
  /** テーブルへの書き込みを失敗させる */
  async function failOn(event: string) {
    await db.run(
      sql.raw(
        `CREATE TRIGGER fail BEFORE ${event} BEGIN SELECT RAISE(ABORT, 'D1_ERROR'); END`,
      ),
    );
  }

  afterEach(async () => {
    await db.run(sql`DROP TRIGGER IF EXISTS fail`);
  });

  it.each(["INSERT ON email_sends", "INSERT ON email_deliveries"])(
    "お知らせと送信の枠のどちらかを確保できなければ、両方を残さず次の実行で送る（%s）",
    async (event) => {
      await subscribe("mother");
      await notify("first");
      await failOn(event);

      await expect(
        sendNotificationEmail("mother", NOW, config, TEST_D1),
      ).rejects.toThrow();

      expect(send).not.toHaveBeenCalled();
      expect(await deliveredIds("mother")).toEqual([]);
      expect(await db.$count(emailSends)).toBe(0);

      await db.run(sql`DROP TRIGGER fail`);
      expect(await sendNotificationEmail("mother", NOW, config, TEST_D1)).toBe(
        "sent",
      );
    },
  );

  it.each(["INSERT ON email_sends", "UPDATE ON email_subscriptions"])(
    "テストメールの予約と送信の枠のどちらかを確保できなければ、予約を残して次の実行で送る（%s）",
    async (event) => {
      await subscribe("mother", { testRequestedAt: before(MINUTE_MS) });
      await failOn(event);

      await expect(
        sendTestEmail("mother", NOW, config, TEST_D1),
      ).rejects.toThrow();

      expect(send).not.toHaveBeenCalled();
      expect(await db.$count(emailSends)).toBe(0);

      await db.run(sql`DROP TRIGGER fail`);
      expect(await sendTestEmail("mother", NOW, config, TEST_D1)).toBe("sent");
    },
  );
});
