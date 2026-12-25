import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { chunkForBoundParameters } from "@/db/batch";
import { getDb } from "@/db/client";
import { type InquiryMessage, inquiries, inquiryMessages } from "@/db/schema";

/** 一覧に出す、最初のメッセージ（お問い合わせの内容）の文字数 */
export const INQUIRY_SUMMARY_LENGTH = 200;

/** お問い合わせを、内容として最初のメッセージの先頭 `INQUIRY_SUMMARY_LENGTH` 文字を付けて読む文 */
function selectInquirySummaries(d1?: D1Database) {
  // 1 つの表だけの SELECT では、選ぶ列の中の列名を表名で修飾しないため、相関サブクエリの列は
  // 表名を付けて書く（付けないと `id` が `inquiry_messages.id` を指す）
  const message = (column: string) =>
    sql`${inquiryMessages}.${sql.identifier(column)}`;
  return getDb(d1)
    .select({
      id: inquiries.id,
      summary: sql<string>`(
        SELECT substr(${message("body")}, 1, ${INQUIRY_SUMMARY_LENGTH})
        FROM ${inquiryMessages}
        WHERE ${message("inquiry_id")} = ${inquiries}.${sql.identifier("id")}
        ORDER BY ${message("created_at")}, ${inquiryMessages}.rowid
        LIMIT 1
      )`,
      status: inquiries.status,
      lastMessageSender: inquiries.lastMessageSender,
      lastMessageAt: inquiries.lastMessageAt,
      closedAt: inquiries.closedAt,
      closedBy: inquiries.closedBy,
      createdAt: inquiries.createdAt,
    })
    .from(inquiries);
}

/**
 * ユーザーのお問い合わせの一覧。最後のメッセージの新しい順にすべて返す（画面はほかの一覧と同じく
 * `paginate` でページに分ける）
 */
export async function listInquiriesForUser(userId: string, d1?: D1Database) {
  return selectInquirySummaries(d1)
    .where(eq(inquiries.userId, userId))
    .orderBy(desc(inquiries.lastMessageAt), desc(sql`${inquiries}.rowid`));
}

export type InquirySummary = Awaited<
  ReturnType<typeof listInquiriesForUser>
>[number];

/** ユーザーのお問い合わせ 1 件。見つからない、またはほかのユーザーのお問い合わせなら null */
export async function getInquirySummaryForUser(
  inquiryId: string,
  userId: string,
  d1?: D1Database,
): Promise<InquirySummary | null> {
  const [inquiry] = await selectInquirySummaries(d1)
    .where(and(eq(inquiries.id, inquiryId), eq(inquiries.userId, userId)))
    .limit(1);
  return inquiry ?? null;
}

/** お問い合わせのメッセージ。どのお問い合わせのものかは、読む関数の返し方で表す */
export type InquiryMessageItem = Omit<InquiryMessage, "inquiryId">;

/**
 * お問い合わせの ID → そのメッセージ（送った順）。お問い合わせを参照できるかは、呼び出し側で確かめる
 */
export async function listInquiryMessages(
  inquiryIds: readonly string[],
  d1?: D1Database,
): Promise<Map<string, InquiryMessageItem[]>> {
  const db = getDb(d1);
  const messages = new Map<string, InquiryMessageItem[]>();
  for (const ids of chunkForBoundParameters([...new Set(inquiryIds)])) {
    const rows = await db
      .select()
      .from(inquiryMessages)
      .where(inArray(inquiryMessages.inquiryId, ids))
      .orderBy(
        asc(inquiryMessages.createdAt),
        asc(sql`${inquiryMessages}.rowid`),
      );
    for (const { inquiryId, ...message } of rows) {
      messages.set(inquiryId, [...(messages.get(inquiryId) ?? []), message]);
    }
  }
  return messages;
}

/**
 * ユーザーのお問い合わせと、そのメッセージ（送った順）。見つからない、またはほかのユーザーの
 * お問い合わせなら null
 */
export async function getInquiryForUser(
  inquiryId: string,
  userId: string,
  d1?: D1Database,
) {
  const db = getDb(d1);
  const [inquiry] = await db
    .select()
    .from(inquiries)
    .where(and(eq(inquiries.id, inquiryId), eq(inquiries.userId, userId)))
    .limit(1);
  if (!inquiry) {
    return null;
  }
  const messages = await listInquiryMessages([inquiryId], d1);
  return { inquiry, messages: messages.get(inquiryId) ?? [] };
}

export type InquiryDetail = NonNullable<
  Awaited<ReturnType<typeof getInquiryForUser>>
>;
