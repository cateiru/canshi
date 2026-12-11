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

// 実際のマイグレーションを適用した DB で確かめる。D1 専用の `db.batch` は順番に実行するだけの
// 簡易実装で補う
let db: ReturnType<typeof getDb>;
vi.mock("@/db/client", () => ({ getDb: () => db }));
const { revalidatePath } = vi.hoisted(() => ({ revalidatePath: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath }));
// ログイン中のユーザーは常に user-1 とする
vi.mock("@/features/auth/presentation/session", () => ({
  requireUser: async () => ({ id: "user-1" }),
}));
const { isRateLimited } = vi.hoisted(() => ({ isRateLimited: vi.fn() }));
vi.mock("@/features/rate-limits/infrastructure/rateLimiter", () => ({
  isRateLimited,
}));

const { closeInquiryAction, createInquiryAction, sendInquiryReplyAction } =
  await import("./actions");
const { MAX_AWAITING_INQUIRIES } = await import("../domain/inquiry");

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
  revalidatePath.mockReset();
  isRateLimited.mockReset();
  isRateLimited.mockResolvedValue(false);
  await db.insert(users).values([
    { id: "user-1", name: "たろう" },
    { id: "user-2", name: "はなこ" },
  ]);
  const repliedAt = new Date("2026-01-01T00:00:00Z");
  await db.insert(inquiries).values([
    {
      id: "inquiry-1",
      userId: "user-1",
      lastMessageSender: "admin",
      lastMessageAt: repliedAt,
    },
    {
      id: "inquiry-2",
      userId: "user-1",
      lastMessageSender: "admin",
      lastMessageAt: repliedAt,
    },
    {
      id: "inquiry-other",
      userId: "user-2",
      lastMessageSender: "admin",
      lastMessageAt: repliedAt,
    },
  ]);
});

function formData(body: string) {
  const data = new FormData();
  data.set("body", body);
  return data;
}

function repliedNotification(
  id: string,
  values: Partial<NewNotification> = {},
): NewNotification {
  return {
    id,
    userId: "user-1",
    kind: "inquiry_replied",
    referenceId: "inquiry-1",
    dedupeKey: `inquiry_replied:${id}`,
    title: "お問い合わせに返信がありました",
    body: "返信",
    url: "/contact/inquiry-1",
    dueAt: new Date("2026-01-01T00:00:00Z"),
    ...values,
  };
}

async function statusOf(id: string) {
  const [row] = await db
    .select({ status: notifications.status })
    .from(notifications)
    .where(eq(notifications.id, id));
  return row.status;
}

describe("sendInquiryReplyAction", () => {
  it("続きを送り、会話のページを表示し直す", async () => {
    const result = await sendInquiryReplyAction(
      "inquiry-1",
      {},
      formData("  ありがとうございます  "),
    );

    expect(result).toEqual({ sentCount: 1 });
    const messages = await db
      .select({ sender: inquiryMessages.sender, body: inquiryMessages.body })
      .from(inquiryMessages)
      .where(eq(inquiryMessages.inquiryId, "inquiry-1"));
    expect(messages).toEqual([
      { sender: "user", body: "ありがとうございます" },
    ]);
    const [inquiry] = await db
      .select()
      .from(inquiries)
      .where(eq(inquiries.id, "inquiry-1"));
    expect(inquiry.lastMessageSender).toBe("user");
    expect(revalidatePath).toHaveBeenCalledWith("/contact/inquiry-1");
    expect(isRateLimited).toHaveBeenCalledWith("inquiry-send", {
      userId: "user-1",
    });
  });

  it("送るたびに、送れた回数を増やす", async () => {
    const first = await sendInquiryReplyAction(
      "inquiry-1",
      {},
      formData("1 通目"),
    );
    expect(
      await sendInquiryReplyAction("inquiry-1", first, formData("2 通目")),
    ).toEqual({ sentCount: 2 });
  });

  it("このお問い合わせへの返信の、未対応の通知を完了にする", async () => {
    await db
      .insert(notifications)
      .values([
        repliedNotification("pending"),
        repliedNotification("snoozed", { status: "snoozed" }),
        repliedNotification("dismissed", { status: "dismissed" }),
        repliedNotification("other-inquiry", { referenceId: "inquiry-2" }),
      ]);

    await sendInquiryReplyAction("inquiry-1", {}, formData("続き"));

    expect(await statusOf("pending")).toBe("done");
    expect(await statusOf("snoozed")).toBe("done");
    expect(await statusOf("dismissed")).toBe("dismissed");
    expect(await statusOf("other-inquiry")).toBe("pending");
  });

  it("ほかのユーザーのお問い合わせには送らず、通知も変えない", async () => {
    await db.insert(notifications).values(
      repliedNotification("other-user", {
        userId: "user-2",
        referenceId: "inquiry-other",
        url: "/contact/inquiry-other",
      }),
    );

    expect(
      await sendInquiryReplyAction("inquiry-other", {}, formData("横から")),
    ).toEqual({ formError: "お問い合わせが見つかりませんでした" });
    expect(await db.select().from(inquiryMessages)).toHaveLength(0);
    expect(await statusOf("other-user")).toBe("pending");
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("解決済み・クローズにしたお問い合わせには送らず、終えた状態を表示し直す", async () => {
    await db
      .update(inquiries)
      .set({ status: "resolved", closedAt: new Date(), closedBy: "admin" })
      .where(eq(inquiries.id, "inquiry-1"));

    expect(
      await sendInquiryReplyAction(
        "inquiry-1",
        { sentCount: 2 },
        formData("続き"),
      ),
    ).toEqual({
      formError:
        "解決済み・クローズにしたお問い合わせには、続きを送れません。別のご用件は、新しくお問い合わせしてください。",
      closed: true,
      sentCount: 2,
    });
    expect(await db.select().from(inquiryMessages)).toHaveLength(0);
    expect(revalidatePath).toHaveBeenCalledWith("/contact/inquiry-1");
  });

  it("内容が空なら送らない", async () => {
    const result = await sendInquiryReplyAction(
      "inquiry-1",
      { sentCount: 1 },
      formData("   "),
    );

    expect(result).toEqual({
      fieldErrors: { body: ["内容を入力してください"] },
      sentCount: 1,
    });
    expect(await db.select().from(inquiryMessages)).toHaveLength(0);
  });

  it("2000 文字を超えると送らない", async () => {
    const result = await sendInquiryReplyAction(
      "inquiry-1",
      {},
      formData("あ".repeat(2001)),
    );

    expect(result.fieldErrors?.body).toEqual([
      "内容は2000文字以内で入力してください",
    ]);
  });

  it("短い時間に送りすぎたら送らない", async () => {
    isRateLimited.mockResolvedValue(true);

    const result = await sendInquiryReplyAction(
      "inquiry-1",
      {},
      formData("続き"),
    );

    expect(result.formError).toMatch(/1 分ほど待ってから/);
    expect(await db.select().from(inquiryMessages)).toHaveLength(0);
  });
});

describe("createInquiryAction", () => {
  it("お問い合わせを送り、会話のページへ移る", async () => {
    const result = await createInquiryAction(
      {},
      formData("  使い方を教えてください  "),
    );

    const created = await db
      .select()
      .from(inquiries)
      .where(eq(inquiries.lastMessageSender, "user"));
    expect(created).toHaveLength(1);
    expect(created[0].userId).toBe("user-1");
    expect(result).toEqual({ redirectTo: `/contact/${created[0].id}` });
    const messages = await db
      .select({ sender: inquiryMessages.sender, body: inquiryMessages.body })
      .from(inquiryMessages)
      .where(eq(inquiryMessages.inquiryId, created[0].id));
    expect(messages).toEqual([
      { sender: "user", body: "使い方を教えてください" },
    ]);
    expect(revalidatePath).toHaveBeenCalledWith("/contact");
    expect(isRateLimited).toHaveBeenCalledWith("inquiry-send", {
      userId: "user-1",
    });
  });

  it("返信を待っているお問い合わせが上限に達していれば送らない", async () => {
    for (let index = 0; index < MAX_AWAITING_INQUIRIES; index++) {
      await createInquiryAction({}, formData(`お問い合わせ ${index}`));
    }

    const result = await createInquiryAction({}, formData("もう 1 件"));
    expect(result.formError).toBe(
      `返信を待っているお問い合わせが${MAX_AWAITING_INQUIRIES}件あります。返信が届いてから、新しくお問い合わせしてください（続きは、それぞれのお問い合わせから送れます）。`,
    );
    expect(result.redirectTo).toBeUndefined();
  });

  it("内容が空なら送らない", async () => {
    expect(await createInquiryAction({}, formData(" "))).toEqual({
      fieldErrors: { body: ["内容を入力してください"] },
    });
    expect(await db.select().from(inquiryMessages)).toHaveLength(0);
  });

  it("短い時間に送りすぎたら送らない", async () => {
    isRateLimited.mockResolvedValue(true);

    const result = await createInquiryAction({}, formData("使い方"));

    expect(result.formError).toMatch(/1 分ほど待ってから/);
    expect(await db.select().from(inquiryMessages)).toHaveLength(0);
  });
});

describe("closeInquiryAction", () => {
  it("解決済みにして、会話のページと一覧を表示し直す", async () => {
    await db.insert(notifications).values(repliedNotification("n-1"));

    expect(await closeInquiryAction("inquiry-1", "resolved")).toEqual({});

    const [inquiry] = await db
      .select()
      .from(inquiries)
      .where(eq(inquiries.id, "inquiry-1"));
    expect(inquiry).toMatchObject({ status: "resolved", closedBy: "user" });
    expect(await statusOf("n-1")).toBe("done");
    expect(revalidatePath).toHaveBeenCalledWith("/contact/inquiry-1");
    expect(revalidatePath).toHaveBeenCalledWith("/contact");
  });

  it("同じ状態への送り直しは成功として扱う", async () => {
    await closeInquiryAction("inquiry-1", "closed");

    expect(await closeInquiryAction("inquiry-1", "closed")).toEqual({});
  });

  it("運営が先に別の状態で終えていたら、そのことを伝える", async () => {
    await db
      .update(inquiries)
      .set({ status: "resolved", closedAt: new Date(), closedBy: "admin" })
      .where(eq(inquiries.id, "inquiry-1"));

    expect(await closeInquiryAction("inquiry-1", "closed")).toEqual({
      error: "このお問い合わせは、すでに解決済みになっています",
    });
    const [inquiry] = await db
      .select()
      .from(inquiries)
      .where(eq(inquiries.id, "inquiry-1"));
    expect(inquiry).toMatchObject({ status: "resolved", closedBy: "admin" });
    expect(revalidatePath).toHaveBeenCalledWith("/contact/inquiry-1");
  });

  it("ほかのユーザーのお問い合わせは終えない", async () => {
    expect(await closeInquiryAction("inquiry-other", "resolved")).toEqual({
      error: "お問い合わせが見つかりませんでした",
    });
    const [inquiry] = await db
      .select()
      .from(inquiries)
      .where(eq(inquiries.id, "inquiry-other"));
    expect(inquiry.status).toBe("open");
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("状態が正しくなければ終えない", async () => {
    for (const status of ["open", "", null, "RESOLVED"]) {
      expect(await closeInquiryAction("inquiry-1", status)).toEqual({
        error: "お問い合わせの状態が正しくありません",
      });
    }
    const [inquiry] = await db
      .select()
      .from(inquiries)
      .where(eq(inquiries.id, "inquiry-1"));
    expect(inquiry.status).toBe("open");
  });
});
