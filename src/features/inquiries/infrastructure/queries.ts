import { and, asc, desc, eq, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { inquiries, inquiryMessages } from "@/db/schema";

/** 一覧に出す、最初のメッセージ（お問い合わせの内容）の文字数 */
export const INQUIRY_SUMMARY_LENGTH = 200;

/**
 * ユーザーのお問い合わせの一覧。最後のメッセージの新しい順にすべて返す（画面はほかの一覧と同じく
 * `paginate` でページに分ける）。内容として、最初のメッセージの先頭 `INQUIRY_SUMMARY_LENGTH` 文字を返す
 */
export async function listInquiriesForUser(userId: string, d1?: D1Database) {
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
      createdAt: inquiries.createdAt,
    })
    .from(inquiries)
    .where(eq(inquiries.userId, userId))
    .orderBy(desc(inquiries.lastMessageAt), desc(sql`${inquiries}.rowid`));
}

export type InquirySummary = Awaited<
  ReturnType<typeof listInquiriesForUser>
>[number];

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
  const messages = await db
    .select({
      id: inquiryMessages.id,
      sender: inquiryMessages.sender,
      body: inquiryMessages.body,
      createdAt: inquiryMessages.createdAt,
    })
    .from(inquiryMessages)
    .where(eq(inquiryMessages.inquiryId, inquiryId))
    .orderBy(
      asc(inquiryMessages.createdAt),
      asc(sql`${inquiryMessages}.rowid`),
    );
  return { inquiry, messages };
}

export type InquiryDetail = NonNullable<
  Awaited<ReturnType<typeof getInquiryForUser>>
>;
