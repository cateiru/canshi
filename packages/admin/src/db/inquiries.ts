import { and, asc, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { insertWhere } from "../../../../src/db/conditionalInsert";
import {
  CLOSED_INQUIRY_LIST_LIMIT,
  type InquiryClosedStatus,
  type InquiryDetail,
  type InquirySummary,
  REPLIED_INQUIRY_LIST_LIMIT,
} from "../models";
import type { AdminDb } from "./client";
import { inquiries, inquiryMessages, notifications, users } from "./schema";

/**
 * お問い合わせ（`inquiries`・`inquiry_messages`）の一覧・詳細と、運営の返信。
 * `queries.ts` と同じく、メインアプリの Drizzle スキーマで読み書きする。
 * 返信の通知の文言・URL・重複を防ぐキーは、メインアプリの
 * `src/features/inquiries/domain/inquiryNotification.ts` と揃えること（テストで一致を確かめる）
 */

export type { InquiryDetail, InquirySummary } from "../models";
export {
  CLOSED_INQUIRY_LIST_LIMIT,
  REPLIED_INQUIRY_LIST_LIMIT,
} from "../models";

/** 一覧に出す、最初のメッセージ（お問い合わせの内容）の文字数 */
const SUMMARY_LENGTH = 200;

/** 返信の通知の本文に入れる、返信の先頭の文字数 */
const NOTIFICATION_BODY_LENGTH = 100;

/** 同じ日時を登録順に並べるための rowid */
const INQUIRY_ROWID = sql`${inquiries}.rowid`;
const MESSAGE_ROWID = sql`${inquiryMessages}.rowid`;

/** お問い合わせと、お問い合わせたユーザーの名前・内容（最初のメッセージの先頭）を読む SELECT */
function selectInquiries(db: AdminDb) {
  // 相関サブクエリの列は、表名で修飾して書く（`id` が `inquiry_messages.id` を指さないように）
  const message = (column: string) =>
    sql`${inquiryMessages}.${sql.identifier(column)}`;
  return db
    .select({
      id: inquiries.id,
      userId: inquiries.userId,
      userName: users.name,
      summary: sql<string>`(
        SELECT substr(${message("body")}, 1, ${SUMMARY_LENGTH})
        FROM ${inquiryMessages}
        WHERE ${message("inquiry_id")} = ${inquiries}.${sql.identifier("id")}
        ORDER BY ${message("created_at")}, ${MESSAGE_ROWID}
        LIMIT 1
      )`,
      lastMessageSender: inquiries.lastMessageSender,
      lastMessageAt: inquiries.lastMessageAt,
      status: inquiries.status,
      closedAt: inquiries.closedAt,
      closedBy: inquiries.closedBy,
      createdAt: inquiries.createdAt,
    })
    .from(inquiries)
    .innerJoin(users, eq(users.id, inquiries.userId));
}

/**
 * お問い合わせの一覧。やりとりを続けているもののうち、返信を待っているもの（最後のメッセージをユーザーが
 * 送ったもの）は待っている時間の長い順にすべて、返信したものは最後のメッセージの新しい順に
 * `REPLIED_INQUIRY_LIST_LIMIT` 件まで返す。解決済み・クローズにしたものは、終えた日時の新しい順に
 * `CLOSED_INQUIRY_LIST_LIMIT` 件まで返す。読んでいる間に状態が変わっても 1 件が 2 つの一覧に重ならないよう、
 * 3 つを 1 つの batch で読む
 */
export async function listInquiries(db: AdminDb): Promise<{
  awaiting: InquirySummary[];
  replied: InquirySummary[];
  closed: InquirySummary[];
}> {
  const open = (sender: "user" | "admin") =>
    and(eq(inquiries.status, "open"), eq(inquiries.lastMessageSender, sender));
  const [awaiting, replied, closed] = await db.batch([
    selectInquiries(db)
      .where(open("user"))
      .orderBy(asc(inquiries.lastMessageAt), asc(INQUIRY_ROWID)),
    selectInquiries(db)
      .where(open("admin"))
      .orderBy(desc(inquiries.lastMessageAt), desc(INQUIRY_ROWID))
      .limit(REPLIED_INQUIRY_LIST_LIMIT),
    selectInquiries(db)
      .where(ne(inquiries.status, "open"))
      .orderBy(desc(inquiries.closedAt), desc(INQUIRY_ROWID))
      .limit(CLOSED_INQUIRY_LIST_LIMIT),
  ]);
  return { awaiting, replied, closed };
}

/** お問い合わせと、そのメッセージ（送った順）。見つからなければ null */
export async function getInquiry(
  db: AdminDb,
  inquiryId: string,
): Promise<InquiryDetail | null> {
  const [[inquiry], messages] = await Promise.all([
    db
      .select({
        id: inquiries.id,
        userId: inquiries.userId,
        userName: users.name,
        lastMessageSender: inquiries.lastMessageSender,
        lastMessageAt: inquiries.lastMessageAt,
        status: inquiries.status,
        closedAt: inquiries.closedAt,
        closedBy: inquiries.closedBy,
        createdAt: inquiries.createdAt,
      })
      .from(inquiries)
      .innerJoin(users, eq(users.id, inquiries.userId))
      .where(eq(inquiries.id, inquiryId)),
    db
      .select({
        id: inquiryMessages.id,
        sender: inquiryMessages.sender,
        body: inquiryMessages.body,
        createdAt: inquiryMessages.createdAt,
      })
      .from(inquiryMessages)
      .where(eq(inquiryMessages.inquiryId, inquiryId))
      .orderBy(asc(inquiryMessages.createdAt), asc(MESSAGE_ROWID)),
  ]);
  return inquiry ? { ...inquiry, messages } : null;
}

/**
 * 返信の通知の文言と URL。メインアプリの `inquiryRepliedNotificationMessage`
 * （`src/features/inquiries/domain/inquiryNotification.ts`）と同じにする
 */
export function inquiryRepliedNotificationMessage(
  inquiryId: string,
  replyBody: string,
) {
  const characters = Array.from(replyBody.trim());
  const body =
    characters.length > NOTIFICATION_BODY_LENGTH
      ? `${characters.slice(0, NOTIFICATION_BODY_LENGTH).join("")}…`
      : characters.join("");
  return {
    title: "お問い合わせに返信がありました",
    body,
    url: `/contact/${encodeURIComponent(inquiryId)}`,
  };
}

/** 返信の通知の重複を防ぐキー。メインアプリの `inquiryRepliedDedupeKey` と同じにする */
export function inquiryRepliedDedupeKey(messageId: string) {
  return `inquiry_replied:${messageId}`;
}

export type ReplyToInquiryResult =
  | "replied"
  | "already-replied"
  | "conflict"
  | "closed"
  | "not-found";

/**
 * お問い合わせに運営として返信し、お問い合わせたユーザーへの通知（`inquiry_replied`）を作る。
 * 本文は前後の空白を除いた値を受け取る。同じ ID で同じ返信を送り直しても、
 * メッセージと通知は 1 件にする（`already-replied`）。ID が別のメッセージに使われていれば
 * `conflict` を返す。お問い合わせが解決済み・クローズなら、新しい返信は追加せずに `closed` を返す
 * （終える前に送った返信の送り直しは `already-replied`）。
 *
 * 次をすべて同じ batch で行う。どの処理も、お問い合わせがまだやりとりを続けている（`open`）ときだけ行い、
 * 追加以外の処理は、同じ返信があるときだけ行う。
 * - メッセージの追加（ID が重なったら何もしない）
 * - お問い合わせの最後のメッセージの更新（追加したメッセージが会話の最後のときだけ。送り直しのあいだに
 *   ユーザーが続きを送っていても、返信待ちを取り消さない）
 * - 同じお問い合わせへの、ほかの返信の未対応の通知を完了にする（最新の返信の通知だけを残す）。
 *   この返信が運営の最後の返信のときだけ行い、古い返信を送り直したときに、後から送った返信の通知を
 *   完了にしない
 * - 通知の追加（重複を防ぐキーが重なったら何もしない）
 *
 * Push はメインアプリの次の定期送信で送る
 */
export async function replyToInquiry(
  db: AdminDb,
  inquiryId: string,
  messageId: string,
  body: string,
): Promise<ReplyToInquiryResult> {
  const [inquiry] = await db
    .select({ userId: inquiries.userId })
    .from(inquiries)
    .where(eq(inquiries.id, inquiryId));
  if (!inquiry) {
    return "not-found";
  }
  const message = inquiryRepliedNotificationMessage(inquiryId, body);
  const dedupeKey = inquiryRepliedDedupeKey(messageId);
  const sameReply = and(
    eq(inquiryMessages.id, messageId),
    eq(inquiryMessages.inquiryId, inquiryId),
    eq(inquiryMessages.sender, "admin"),
    eq(inquiryMessages.body, body),
  );
  const replyExists = sql`EXISTS (
    SELECT 1 FROM ${inquiryMessages}
    WHERE ${sameReply}
  )`;
  const replyCreatedAt = sql`(SELECT ${inquiryMessages.createdAt} FROM ${inquiryMessages} WHERE ${inquiryMessages.id} = ${messageId})`;
  const replyRowid = sql`(SELECT ${MESSAGE_ROWID} FROM ${inquiryMessages} WHERE ${inquiryMessages.id} = ${messageId})`;
  // この返信より後に送られたメッセージ（`sender` を渡すと、その側のものだけ）がないとき
  const noLaterMessage = (sender?: "admin") => sql`NOT EXISTS (
    SELECT 1 FROM ${inquiryMessages}
    WHERE ${inquiryMessages.inquiryId} = ${inquiryId}
      ${sender ? sql`AND ${inquiryMessages.sender} = ${sender}` : sql``}
      AND (
        ${inquiryMessages.createdAt} > ${replyCreatedAt}
        OR (${inquiryMessages.createdAt} = ${replyCreatedAt} AND ${MESSAGE_ROWID} > ${replyRowid})
      )
  )`;
  // 確認してから書き込むまでの間に終えられても返信を残さないよう、状態は書き込みの文の中で確かめる
  const openInquiry = sql`EXISTS (
    SELECT 1 FROM ${inquiries}
    WHERE ${inquiries.id} = ${inquiryId} AND ${inquiries.status} = 'open'
  )`;
  const [added] = await db.batch([
    insertWhere(
      db,
      inquiryMessages,
      { id: messageId, inquiryId, sender: "admin", body },
      openInquiry,
    )
      .onConflictDoNothing()
      .returning({ id: inquiryMessages.id }),
    db
      .update(inquiries)
      .set({ lastMessageSender: "admin", lastMessageAt: replyCreatedAt })
      .where(
        and(
          eq(inquiries.id, inquiryId),
          eq(inquiries.status, "open"),
          replyExists,
          noLaterMessage(),
        ),
      ),
    db
      .update(notifications)
      .set({ status: "done", updatedAt: new Date() })
      .where(
        and(
          eq(notifications.kind, "inquiry_replied"),
          eq(notifications.referenceId, inquiryId),
          eq(notifications.userId, inquiry.userId),
          inArray(notifications.status, ["pending", "snoozed"]),
          ne(notifications.dedupeKey, dedupeKey),
          openInquiry,
          replyExists,
          noLaterMessage("admin"),
        ),
      ),
    insertWhere(
      db,
      notifications,
      {
        userId: inquiry.userId,
        kind: "inquiry_replied",
        referenceId: inquiryId,
        dedupeKey,
        title: message.title,
        body: message.body,
        url: message.url,
        dueAt: new Date(),
        status: "pending",
      },
      and(openInquiry, replyExists),
    ).onConflictDoNothing({ target: notifications.dedupeKey }),
  ]);
  if (added.length > 0) {
    return "replied";
  }
  const [existingMessage] = await db
    .select({
      sameReply: sql<number>`${sameReply}`.mapWith(Boolean),
    })
    .from(inquiryMessages)
    .where(eq(inquiryMessages.id, messageId));
  if (existingMessage) {
    return existingMessage.sameReply ? "already-replied" : "conflict";
  }
  // ID が使われていないのに追加できなかったのは、お問い合わせを終えていたため
  return "closed";
}

export type CloseInquiryResult =
  | { result: "closed" }
  | { result: "already-closed"; current: InquiryClosedStatus }
  | { result: "not-found" };

/**
 * お問い合わせを運営として解決済み・クローズにする。やりとりを続けているお問い合わせだけを変え、
 * 状態の確認は UPDATE の文の中で行う（ユーザーが同時に終えたら、先に書き込んだほうの状態になる）。
 * すでに終えていれば変えずに、今の状態を返す（`already-closed`）。
 *
 * ユーザーがまだ読んでいない返信の通知は、返信してすぐ終えても届くよう、完了にしない。
 * 終えたことは通知しない
 */
export async function closeInquiry(
  db: AdminDb,
  inquiryId: string,
  status: InquiryClosedStatus,
): Promise<CloseInquiryResult> {
  const [closed, [inquiry]] = await db.batch([
    db
      .update(inquiries)
      .set({ status, closedAt: sql`(unixepoch())`, closedBy: "admin" })
      .where(and(eq(inquiries.id, inquiryId), eq(inquiries.status, "open")))
      .returning({ id: inquiries.id }),
    db
      .select({ status: inquiries.status })
      .from(inquiries)
      .where(eq(inquiries.id, inquiryId)),
  ]);
  if (closed.length > 0) {
    return { result: "closed" };
  }
  if (!inquiry || inquiry.status === "open") {
    return { result: "not-found" };
  }
  return { result: "already-closed", current: inquiry.status };
}
