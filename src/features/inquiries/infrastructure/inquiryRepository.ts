import { and, count, eq, inArray, type SQL, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { insertWhere } from "@/db/conditionalInsert";
import { inquiries, inquiryMessages, notifications } from "@/db/schema";
import type { InquiryRepository } from "../domain/inquiryRepository";

/**
 * お問い合わせへの運営の返信を知らせる、ユーザーの未対応の通知（`inquiry_replied`）を完了にする文。
 * `when` が真のときだけ完了にする（続きを追加できたとき・お問い合わせを終えたとき）
 */
function completeRepliedNotifications(
  db: ReturnType<typeof getDb>,
  inquiryId: string,
  userId: string,
  when: SQL,
) {
  return db
    .update(notifications)
    .set({ status: "done", updatedAt: new Date() })
    .where(
      and(
        eq(notifications.kind, "inquiry_replied"),
        eq(notifications.referenceId, inquiryId),
        eq(notifications.userId, userId),
        inArray(notifications.status, ["pending", "snoozed"]),
        when,
      ),
    );
}

/** D1 に保存する `InquiryRepository`。`d1` を省略すると Next.js のリクエストの D1 を使う */
export function createInquiryRepository(d1?: D1Database): InquiryRepository {
  const db = getDb(d1);
  return {
    async createWithinLimit(userId, body, maxAwaiting) {
      const inquiryId = crypto.randomUUID();
      const awaitingCount = db
        .select({ awaitingCount: count() })
        .from(inquiries)
        .where(
          and(
            eq(inquiries.userId, userId),
            eq(inquiries.status, "open"),
            eq(inquiries.lastMessageSender, "user"),
          ),
        );
      const createdInquiry = sql`EXISTS (
        SELECT 1 FROM ${inquiries} WHERE ${inquiries.id} = ${inquiryId}
      )`;
      // 上限は、別のお問い合わせが同時に送られても超えないよう、INSERT の文の中で数える。
      // 最初のメッセージは、お問い合わせを作れたときだけ追加し、日時をお問い合わせと揃える
      const [created] = await db.batch([
        insertWhere(
          db,
          inquiries,
          {
            id: inquiryId,
            userId,
            lastMessageSender: "user",
            lastMessageAt: sql`(unixepoch())`,
          },
          sql`(${awaitingCount}) < ${maxAwaiting}`,
        ).returning({ id: inquiries.id }),
        insertWhere(
          db,
          inquiryMessages,
          {
            inquiryId,
            sender: "user",
            body,
            createdAt: sql`(SELECT ${inquiries.createdAt} FROM ${inquiries} WHERE ${inquiries.id} = ${inquiryId})`,
          },
          createdInquiry,
        ),
      ]);
      return created.length > 0 ? inquiryId : null;
    },

    async addUserMessage(inquiryId, userId, body) {
      const messageId = crypto.randomUUID();
      const ownInquiry = and(
        eq(inquiries.id, inquiryId),
        eq(inquiries.userId, userId),
      );
      const addedMessage = sql`EXISTS (SELECT 1 FROM ${inquiryMessages} WHERE ${inquiryMessages.id} = ${messageId})`;
      // 持ち主と状態の確認は、確認してから書き込むまでの間に変わらないよう、書き込みの文の中で行う。
      // 最後のメッセージの日時は、追加したメッセージの日時に揃える。続きを送ったら、運営の返信を
      // 知らせる未対応の通知は対応済みにする（メッセージを追加できたときだけ）。
      // 追加できなかった理由（見つからない・終えた）は、同じ batch で読んだ状態で見分ける
      const [added, , , [inquiry]] = await db.batch([
        insertWhere(
          db,
          inquiryMessages,
          { id: messageId, inquiryId, sender: "user", body },
          sql`EXISTS (SELECT 1 FROM ${inquiries} WHERE ${and(ownInquiry, eq(inquiries.status, "open"))})`,
        ).returning({ id: inquiryMessages.id }),
        db
          .update(inquiries)
          .set({
            lastMessageSender: "user",
            lastMessageAt: sql`(SELECT ${inquiryMessages.createdAt} FROM ${inquiryMessages} WHERE ${inquiryMessages.id} = ${messageId})`,
          })
          .where(and(ownInquiry, addedMessage)),
        completeRepliedNotifications(db, inquiryId, userId, addedMessage),
        db
          .select({ status: inquiries.status })
          .from(inquiries)
          .where(ownInquiry),
      ]);
      if (added.length > 0) {
        return "sent";
      }
      return inquiry ? "closed" : "not-found";
    },

    async closeByUser(inquiryId, userId, status) {
      const ownInquiry = and(
        eq(inquiries.id, inquiryId),
        eq(inquiries.userId, userId),
      );
      const openInquiry = and(ownInquiry, eq(inquiries.status, "open"));
      // 通知は、まだやりとりを続けているときだけ完了にし、その直後に同じ条件で状態を変える。
      // 同じ操作を送り直したとき（もう終えているとき）は、後から届いた通知を完了にしない。
      // 変えられなかった理由（見つからない・もう終えた）は、同じ batch で読んだ状態で見分ける
      const [, closed, [inquiry]] = await db.batch([
        completeRepliedNotifications(
          db,
          inquiryId,
          userId,
          sql`EXISTS (SELECT 1 FROM ${inquiries} WHERE ${openInquiry})`,
        ),
        db
          .update(inquiries)
          .set({ status, closedAt: sql`(unixepoch())`, closedBy: "user" })
          .where(openInquiry)
          .returning({ id: inquiries.id }),
        db
          .select({ status: inquiries.status })
          .from(inquiries)
          .where(ownInquiry),
      ]);
      if (closed.length > 0) {
        return { status: "closed" };
      }
      if (!inquiry || inquiry.status === "open") {
        return { status: "not-found" };
      }
      return { status: "already-closed", current: inquiry.status };
    },
  };
}
