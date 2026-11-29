import { and, count, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { insertWhere } from "@/db/conditionalInsert";
import { inquiries, inquiryMessages, notifications } from "@/db/schema";
import type { InquiryRepository } from "../domain/inquiryRepository";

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
      // 持ち主の確認は、確認してから書き込むまでの間に変わらないよう、書き込みの文の中で行う。
      // 最後のメッセージの日時は、追加したメッセージの日時に揃える。続きを送ったら、運営の返信を
      // 知らせる未対応の通知は対応済みにする（メッセージを追加できたときだけ）
      const [added] = await db.batch([
        insertWhere(
          db,
          inquiryMessages,
          { id: messageId, inquiryId, sender: "user", body },
          sql`EXISTS (SELECT 1 FROM ${inquiries} WHERE ${ownInquiry})`,
        ).returning({ id: inquiryMessages.id }),
        db
          .update(inquiries)
          .set({
            lastMessageSender: "user",
            lastMessageAt: sql`(SELECT ${inquiryMessages.createdAt} FROM ${inquiryMessages} WHERE ${inquiryMessages.id} = ${messageId})`,
          })
          .where(and(ownInquiry, addedMessage)),
        db
          .update(notifications)
          .set({ status: "done", updatedAt: new Date() })
          .where(
            and(
              eq(notifications.kind, "inquiry_replied"),
              eq(notifications.referenceId, inquiryId),
              eq(notifications.userId, userId),
              inArray(notifications.status, ["pending", "snoozed"]),
              addedMessage,
            ),
          ),
      ]);
      return added.length > 0;
    },
  };
}
