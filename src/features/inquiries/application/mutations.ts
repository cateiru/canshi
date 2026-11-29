import { MAX_AWAITING_INQUIRIES } from "../domain/inquiry";
import { createInquiryRepository } from "../infrastructure/inquiryRepository";

/*
 * お問い合わせ（ユースケース）。ユーザーは画面から送り、運営は管理画面
 * （`packages/admin`）から返信する
 */

export type CreateInquiryResult =
  | { status: "created"; inquiryId: string }
  | { status: "limit-reached" };

/**
 * お問い合わせを送る。返信を待っているお問い合わせが上限（`MAX_AWAITING_INQUIRIES`）に
 * 達していれば作らない。`body` は入力の規則（`../domain/schema.ts`）で確かめたもの
 */
export async function createInquiry(
  userId: string,
  body: string,
  d1?: D1Database,
): Promise<CreateInquiryResult> {
  const inquiryId = await createInquiryRepository(d1).createWithinLimit(
    userId,
    body,
    MAX_AWAITING_INQUIRIES,
  );
  return inquiryId
    ? { status: "created", inquiryId }
    : { status: "limit-reached" };
}

export type AddInquiryMessageResult = "sent" | "not-found";

/**
 * ユーザーのお問い合わせに、続きのメッセージを送る。お問い合わせが見つからない、または
 * ほかのユーザーのものなら送らない
 */
export async function addInquiryMessage(
  inquiryId: string,
  userId: string,
  body: string,
  d1?: D1Database,
): Promise<AddInquiryMessageResult> {
  const added = await createInquiryRepository(d1).addUserMessage(
    inquiryId,
    userId,
    body,
  );
  return added ? "sent" : "not-found";
}
