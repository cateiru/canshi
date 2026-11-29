// @vitest-environment node
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/sql-js";
import { migrate } from "drizzle-orm/sql-js/migrator";
import initSqlJs from "sql.js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { getDb } from "@/db/client";
import { inquiries, inquiryMessages, users } from "@/db/schema";

// 実際のマイグレーションを適用した DB で確かめる。D1 専用の `db.batch` は順番に実行するだけの
// 簡易実装で補う
let db: ReturnType<typeof getDb>;
vi.mock("@/db/client", () => ({ getDb: () => db }));

const { addInquiryMessage, createInquiry } = await import("./mutations");
const { MAX_AWAITING_INQUIRIES } = await import("../domain/inquiry");
const { getInquiryForUser, listInquiriesForUser } = await import(
  "../infrastructure/queries"
);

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

async function created(userId: string, body: string) {
  const result = await createInquiry(userId, body);
  if (result.status !== "created") {
    throw new Error("お問い合わせを作れませんでした");
  }
  return result.inquiryId;
}

describe("createInquiry", () => {
  it("お問い合わせと最初のメッセージを作り、返信待ちにする", async () => {
    const inquiryId = await created("user-1", "体重のグラフが表示されません");

    const detail = await getInquiryForUser(inquiryId, "user-1");
    expect(detail?.inquiry).toMatchObject({
      userId: "user-1",
      lastMessageSender: "user",
    });
    expect(detail?.messages).toEqual([
      {
        id: expect.any(String),
        sender: "user",
        body: "体重のグラフが表示されません",
        createdAt: detail?.inquiry.createdAt,
      },
    ]);
    expect(detail?.inquiry.lastMessageAt).toEqual(detail?.inquiry.createdAt);
  });

  it("返信待ちが上限に達していれば作らない", async () => {
    for (let index = 0; index < MAX_AWAITING_INQUIRIES; index++) {
      await created("user-1", `お問い合わせ ${index}`);
    }

    expect(await createInquiry("user-1", "もう 1 件")).toEqual({
      status: "limit-reached",
    });
    expect(await db.select().from(inquiries)).toHaveLength(
      MAX_AWAITING_INQUIRIES,
    );
    expect(await db.select().from(inquiryMessages)).toHaveLength(
      MAX_AWAITING_INQUIRIES,
    );
    // ほかのユーザーの数には含めない
    expect((await createInquiry("user-2", "別の人")).status).toBe("created");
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

    expect((await createInquiry("user-1", "もう 1 件")).status).toBe("created");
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

    expect(await addInquiryMessage(inquiryId, "user-1", "続きの内容")).toBe(
      "sent",
    );

    const detail = await getInquiryForUser(inquiryId, "user-1");
    expect(detail?.messages.map((message) => message.body)).toEqual([
      "最初の内容",
      "続きの内容",
    ]);
    expect(detail?.inquiry.lastMessageSender).toBe("user");
    expect(detail?.inquiry.lastMessageAt).toEqual(
      detail?.messages[1].createdAt,
    );
  });

  it("ほかのユーザーのお問い合わせには追加しない", async () => {
    const inquiryId = await created("user-1", "最初の内容");

    expect(await addInquiryMessage(inquiryId, "user-2", "横から")).toBe(
      "not-found",
    );
    expect(await addInquiryMessage("missing", "user-1", "ない")).toBe(
      "not-found",
    );
    expect(await db.select().from(inquiryMessages)).toHaveLength(1);
  });

  it("返信待ちの上限に達していても、続きは送れる", async () => {
    for (let index = 0; index < MAX_AWAITING_INQUIRIES; index++) {
      await created("user-1", `お問い合わせ ${index}`);
    }
    const [first] = await db.select().from(inquiries).limit(1);

    expect(await addInquiryMessage(first.id, "user-1", "続き")).toBe("sent");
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

    const items = await listInquiriesForUser("user-1");
    expect(items.map((item) => [item.id, item.summary])).toEqual([
      [newer, "新しいお問い合わせ"],
      [older, "古いお問い合わせ"],
    ]);
  });

  it("内容は最初のメッセージの先頭だけを返す", async () => {
    const inquiryId = await created("user-1", "あ".repeat(300));
    await addInquiryMessage(inquiryId, "user-1", "続き");

    const [item] = await listInquiriesForUser("user-1");
    expect(item.summary).toBe("あ".repeat(200));
  });
});

describe("getInquiryForUser", () => {
  it("ほかのユーザーのお問い合わせは返さない", async () => {
    const inquiryId = await created("user-1", "最初の内容");

    expect(await getInquiryForUser(inquiryId, "user-2")).toBeNull();
    expect(await getInquiryForUser("missing", "user-1")).toBeNull();
  });

  it("同じ日時のメッセージは送った順に返す", async () => {
    const inquiryId = await created("user-1", "1 通目");
    const [{ createdAt }] = await db
      .select({ createdAt: inquiries.createdAt })
      .from(inquiries);
    await db.insert(inquiryMessages).values([
      { inquiryId, sender: "admin", body: "2 通目", createdAt },
      { inquiryId, sender: "user", body: "3 通目", createdAt },
    ]);

    const detail = await getInquiryForUser(inquiryId, "user-1");
    expect(detail?.messages.map((message) => message.body)).toEqual([
      "1 通目",
      "2 通目",
      "3 通目",
    ]);
  });
});
