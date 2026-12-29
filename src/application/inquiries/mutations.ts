import {
  type InquiryClosedStatus,
  MAX_AWAITING_INQUIRIES,
} from "@/domain/entity/inquiry";
import type {
  AddUserMessageResult,
  CloseInquiryResult,
} from "@/domain/inquiries/inquiryRepository";
import { createInquiryRepository } from "@/infrastructure/inquiries/inquiryRepository";

/*
 * お問い合わせ（ユースケース）。ユーザーは画面から送り、運営は管理画面
 * （`packages/admin`）から返信する。どちらも、お問い合わせを解決済み・クローズにして終えられる
 */

export type CreateInquiryResult =
  { status: "created"; inquiryId: string } | { status: "limit-reached" };

/**
 * お問い合わせを送る。返信を待っているお問い合わせが上限（`MAX_AWAITING_INQUIRIES`）に
 * 達していれば作らない。`body` は入力の規則（`src/domain/inquiries/schema.ts`）で確かめたもの
 */
export async function createInquiry(
  userId: string,
  body: string,
  d1: D1Database,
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

export type AddInquiryMessageResult = AddUserMessageResult;

/**
 * ユーザーのお問い合わせに、続きのメッセージを送る。お問い合わせが見つからない、または
 * ほかのユーザーのものなら `not-found`、解決済み・クローズなら `closed` で、送らない
 */
export async function addInquiryMessage(
  inquiryId: string,
  userId: string,
  body: string,
  d1: D1Database,
): Promise<AddInquiryMessageResult> {
  return createInquiryRepository(d1).addUserMessage(inquiryId, userId, body);
}

export type { CloseInquiryResult };

/**
 * ユーザーが自分のお問い合わせを解決済み・クローズにして終える。終えた後は戻せず、続きも運営の返信も
 * 送れない。見つからない、またはほかのユーザーのものなら `not-found`、すでに終えていれば変えずに
 * `already-closed`
 */
export async function closeInquiry(
  inquiryId: string,
  userId: string,
  status: InquiryClosedStatus,
  d1: D1Database,
): Promise<CloseInquiryResult> {
  return createInquiryRepository(d1).closeByUser(inquiryId, userId, status);
}
