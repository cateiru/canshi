// @vitest-environment node

import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/sql-js";
import { migrate } from "drizzle-orm/sql-js/migrator";
import initSqlJs from "sql.js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { getDb } from "@/db/client";
import {
  inquiries,
  inquiryMessages,
  type NewNotification,
  notifications,
  users,
} from "@/db/schema";
import { TEST_D1 } from "@/db/testing/testDb";

// 実際のマイグレーションを適用した DB で確かめる。D1 専用の `db.batch` は順番に実行するだけの
// 簡易実装で補う
let db: ReturnType<typeof getDb>;
vi.mock("@/db/client", () => ({ getDb: () => db }));

const { addInquiryMessage, closeInquiry, createInquiry } = await import(
  "./mutations"
);
const { MAX_AWAITING_INQUIRIES } = await import("@/domain/entity/inquiry");
const { getInquirySummaryForUser, listInquiriesForUser, listInquiryMessages } =
  await import("@/infrastructure/inquiries/queries");

beforeEach(async () => {
  const SQL = await initSqlJs();
  const raw = drizzle(new SQL.Database());
  await migrate(raw, { migrationsFolder: "./drizzle" });
  db = raw as unknown as ReturnType<typeof getDb>;
  // biome-ignore lint/suspicious/noExplicitAny: テスト用に D1 の batch を簡易実装する
  (db as any).batch = async (statements: PromiseLike<unknown>[]) => {
    const results: unknown[] = [];
    for (const statement of statements) {
      results.push(await statement);
    }
    return results;
  };
  await db.insert(users).values([
    { id: "user-1", name: "たろう" },
    { id: "user-2", name: "はなこ" },
  ]);
});

function repliedNotification(
  id: string,
  inquiryId: string,
  values: Partial<NewNotification> = {},
): NewNotification {
  return {
    id,
    userId: "user-1",
    kind: "inquiry_replied",
    referenceId: inquiryId,
    dedupeKey: `inquiry_replied:${id}`,
    title: "お問い合わせに返信がありました",
    body: "返信",
    url: `/contact/${inquiryId}`,
    dueAt: new Date("2026-01-01T00:00:00Z"),
    status: "pending",
    ...values,
  };
}

async function notificationStatus(id: string) {
  const [row] = await db
    .select({ status: notifications.status })
    .from(notifications)
    .where(eq(notifications.id, id));
  return row.status;
}

async function created(userId: string, body: string) {
  const result = await createInquiry(userId, body, TEST_D1);
  if (result.status !== "created") {
    throw new Error("お問い合わせを作れませんでした");
  }
  return result.inquiryId;
}

async function readInquiry(inquiryId: string) {
  const [inquiry] = await db
    .select()
    .from(inquiries)
    .where(eq(inquiries.id, inquiryId));
  const messages = await listInquiryMessages([inquiryId], TEST_D1);
  return { inquiry, messages: messages.get(inquiryId) ?? [] };
}

describe("createInquiry", () => {
  it("お問い合わせと最初のメッセージを作り、返信待ちにする", async () => {
    const inquiryId = await created("user-1", "体重のグラフが表示されません");

    const detail = await readInquiry(inquiryId);
    expect(detail.inquiry).toMatchObject({
      userId: "user-1",
      lastMessageSender: "user",
      status: "open",
      closedAt: null,
      closedBy: null,
    });
    expect(detail.messages).toEqual([
      {
        id: expect.any(String),
        sender: "user",
        body: "体重のグラフが表示されません",
        createdAt: detail.inquiry.createdAt,
      },
    ]);
    expect(detail.inquiry.lastMessageAt).toEqual(detail.inquiry.createdAt);
  });

  it("返信待ちが上限に達していれば作らない", async () => {
    for (let index = 0; index < MAX_AWAITING_INQUIRIES; index++) {
      await created("user-1", `お問い合わせ ${index}`);
    }

    expect(await createInquiry("user-1", "もう 1 件", TEST_D1)).toEqual({
      status: "limit-reached",
    });
    expect(await db.select().from(inquiries)).toHaveLength(
      MAX_AWAITING_INQUIRIES,
    );
    expect(await db.select().from(inquiryMessages)).toHaveLength(
      MAX_AWAITING_INQUIRIES,
    );
    // ほかのユーザーの数には含めない
    expect((await createInquiry("user-2", "別の人", TEST_D1)).status).toBe(
      "created",
    );
  });

  it("運営が返信したお問い合わせは、上限に数えない", async () => {
    for (let index = 0; index < MAX_AWAITING_INQUIRIES; index++) {
      await created("user-1", `お問い合わせ ${index}`);
    }
    const [first] = await db.select().from(inquiries).limit(1);
    await db
      .update(inquiries)
      .set({ lastMessageSender: "admin" })
      .where(eq(inquiries.id, first.id));

    expect((await createInquiry("user-1", "もう 1 件", TEST_D1)).status).toBe(
      "created",
    );
  });

  it("解決済み・クローズにしたお問い合わせは、上限に数えない", async () => {
    for (let index = 0; index < MAX_AWAITING_INQUIRIES; index++) {
      await created("user-1", `お問い合わせ ${index}`);
    }
    const [first] = await db.select().from(inquiries).limit(1);
    expect(
      (await closeInquiry(first.id, "user-1", "closed", TEST_D1)).status,
    ).toBe("closed");

    expect((await createInquiry("user-1", "もう 1 件", TEST_D1)).status).toBe(
      "created",
    );
  });
});

describe("addInquiryMessage", () => {
  it("続きのメッセージを追加し、返信待ちに戻す", async () => {
    const inquiryId = await created("user-1", "最初の内容");
    await db
      .update(inquiries)
      .set({
        lastMessageSender: "admin",
        lastMessageAt: new Date("2026-01-01T00:00:00Z"),
      })
      .where(eq(inquiries.id, inquiryId));

    expect(
      await addInquiryMessage(inquiryId, "user-1", "続きの内容", TEST_D1),
    ).toBe("sent");

    const detail = await readInquiry(inquiryId);
    expect(detail.messages.map((message) => message.body)).toEqual([
      "最初の内容",
      "続きの内容",
    ]);
    expect(detail.inquiry.lastMessageSender).toBe("user");
    expect(detail.inquiry.lastMessageAt).toEqual(detail.messages[1].createdAt);
  });

  it("ほかのユーザーのお問い合わせには追加しない", async () => {
    const inquiryId = await created("user-1", "最初の内容");

    expect(
      await addInquiryMessage(inquiryId, "user-2", "横から", TEST_D1),
    ).toBe("not-found");
    expect(await addInquiryMessage("missing", "user-1", "ない", TEST_D1)).toBe(
      "not-found",
    );
    expect(await db.select().from(inquiryMessages)).toHaveLength(1);
  });

  it("返信待ちの上限に達していても、続きは送れる", async () => {
    for (let index = 0; index < MAX_AWAITING_INQUIRIES; index++) {
      await created("user-1", `お問い合わせ ${index}`);
    }
    const [first] = await db.select().from(inquiries).limit(1);

    expect(await addInquiryMessage(first.id, "user-1", "続き", TEST_D1)).toBe(
      "sent",
    );
  });

  it("解決済み・クローズにしたお問い合わせには追加せず、通知も変えない", async () => {
    const resolved = await created("user-1", "解決したお問い合わせ");
    const closed = await created("user-1", "クローズしたお問い合わせ");
    await closeInquiry(resolved, "user-1", "resolved", TEST_D1);
    await closeInquiry(closed, "user-1", "closed", TEST_D1);
    await db.insert(notifications).values(repliedNotification("n-1", resolved));
    const [before] = await db
      .select()
      .from(inquiries)
      .where(eq(inquiries.id, resolved));

    expect(await addInquiryMessage(resolved, "user-1", "続き", TEST_D1)).toBe(
      "closed",
    );
    expect(await addInquiryMessage(closed, "user-1", "続き", TEST_D1)).toBe(
      "closed",
    );

    expect(await db.select().from(inquiryMessages)).toHaveLength(2);
    const [after] = await db
      .select()
      .from(inquiries)
      .where(eq(inquiries.id, resolved));
    expect(after).toEqual(before);
    expect(await notificationStatus("n-1")).toBe("pending");
  });
});

describe("closeInquiry", () => {
  it("ユーザーが終えた状態と日時を残す", async () => {
    const inquiryId = await created("user-1", "最初の内容");

    expect(
      await closeInquiry(inquiryId, "user-1", "resolved", TEST_D1),
    ).toEqual({
      status: "closed",
    });

    const detail = await readInquiry(inquiryId);
    expect(detail.inquiry).toMatchObject({
      status: "resolved",
      closedBy: "user",
      closedAt: expect.any(Date),
      // 最後のメッセージは変えない
      lastMessageSender: "user",
    });
    const [item] = await listInquiriesForUser("user-1", TEST_D1);
    expect(item.status).toBe("resolved");
  });

  it("クローズにもできる", async () => {
    const inquiryId = await created("user-1", "最初の内容");

    expect(
      (await closeInquiry(inquiryId, "user-1", "closed", TEST_D1)).status,
    ).toBe("closed");
    const detail = await readInquiry(inquiryId);
    expect(detail.inquiry.status).toBe("closed");
  });

  it("このお問い合わせへの返信の、本人の未対応の通知だけを完了にする", async () => {
    const inquiryId = await created("user-1", "最初の内容");
    const otherInquiryId = await created("user-1", "別のお問い合わせ");
    await db
      .insert(notifications)
      .values([
        repliedNotification("pending", inquiryId),
        repliedNotification("snoozed", inquiryId, { status: "snoozed" }),
        repliedNotification("dismissed", inquiryId, { status: "dismissed" }),
        repliedNotification("other-inquiry", otherInquiryId),
        repliedNotification("other-user", inquiryId, { userId: "user-2" }),
      ]);

    await closeInquiry(inquiryId, "user-1", "resolved", TEST_D1);

    expect(await notificationStatus("pending")).toBe("done");
    expect(await notificationStatus("snoozed")).toBe("done");
    expect(await notificationStatus("dismissed")).toBe("dismissed");
    expect(await notificationStatus("other-inquiry")).toBe("pending");
    expect(await notificationStatus("other-user")).toBe("pending");
  });

  it("すでに終えていれば変えず、今の状態を返す。後から届いた通知も完了にしない", async () => {
    const inquiryId = await created("user-1", "最初の内容");
    await closeInquiry(inquiryId, "user-1", "resolved", TEST_D1);
    const [before] = await db
      .select()
      .from(inquiries)
      .where(eq(inquiries.id, inquiryId));
    await db
      .insert(notifications)
      .values(repliedNotification("n-1", inquiryId));

    expect(
      await closeInquiry(inquiryId, "user-1", "resolved", TEST_D1),
    ).toEqual({
      status: "already-closed",
      current: "resolved",
    });
    expect(await closeInquiry(inquiryId, "user-1", "closed", TEST_D1)).toEqual({
      status: "already-closed",
      current: "resolved",
    });

    const [after] = await db
      .select()
      .from(inquiries)
      .where(eq(inquiries.id, inquiryId));
    expect(after).toEqual(before);
    expect(await notificationStatus("n-1")).toBe("pending");
  });

  it("ほかのユーザーのお問い合わせは終えない", async () => {
    const inquiryId = await created("user-1", "最初の内容");
    await db
      .insert(notifications)
      .values(repliedNotification("n-1", inquiryId));

    expect(
      await closeInquiry(inquiryId, "user-2", "resolved", TEST_D1),
    ).toEqual({
      status: "not-found",
    });
    expect(
      await closeInquiry("missing", "user-1", "resolved", TEST_D1),
    ).toEqual({
      status: "not-found",
    });

    const detail = await readInquiry(inquiryId);
    expect(detail.inquiry).toMatchObject({
      status: "open",
      closedAt: null,
      closedBy: null,
    });
    expect(await notificationStatus("n-1")).toBe("pending");
  });
});

describe("listInquiriesForUser", () => {
  it("自分のお問い合わせを、最後のメッセージの新しい順に返す", async () => {
    const older = await created("user-1", "古いお問い合わせ");
    const newer = await created("user-1", "新しいお問い合わせ");
    await created("user-2", "ほかの人のお問い合わせ");
    await db
      .update(inquiries)
      .set({ lastMessageAt: new Date("2026-01-01T00:00:00Z") })
      .where(eq(inquiries.id, older));
    await db
      .update(inquiries)
      .set({ lastMessageAt: new Date("2026-01-02T00:00:00Z") })
      .where(eq(inquiries.id, newer));

    const items = await listInquiriesForUser("user-1", TEST_D1);
    expect(items.map((item) => [item.id, item.summary])).toEqual([
      [newer, "新しいお問い合わせ"],
      [older, "古いお問い合わせ"],
    ]);
  });

  it("内容は最初のメッセージの先頭だけを返す", async () => {
    const inquiryId = await created("user-1", "あ".repeat(300));
    await addInquiryMessage(inquiryId, "user-1", "続き", TEST_D1);

    const [item] = await listInquiriesForUser("user-1", TEST_D1);
    expect(item.summary).toBe("あ".repeat(200));
  });
});

describe("getInquirySummaryForUser", () => {
  it("ほかのユーザーのお問い合わせは返さない", async () => {
    const inquiryId = await created("user-1", "最初の内容");

    expect(
      await getInquirySummaryForUser(inquiryId, "user-2", TEST_D1),
    ).toBeNull();
    expect(
      await getInquirySummaryForUser("missing", "user-1", TEST_D1),
    ).toBeNull();
  });
});

describe("listInquiryMessages", () => {
  it("同じ日時のメッセージは送った順に返す", async () => {
    const inquiryId = await created("user-1", "1 通目");
    const [{ createdAt }] = await db
      .select({ createdAt: inquiries.createdAt })
      .from(inquiries);
    await db.insert(inquiryMessages).values([
      { inquiryId, sender: "admin", body: "2 通目", createdAt },
      { inquiryId, sender: "user", body: "3 通目", createdAt },
    ]);

    const detail = await readInquiry(inquiryId);
    expect(detail.messages.map((message) => message.body)).toEqual([
      "1 通目",
      "2 通目",
      "3 通目",
    ]);
  });
});
