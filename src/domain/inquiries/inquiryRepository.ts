import type { InquiryClosedStatus } from "@/domain/entity/inquiry";

/** 続きのメッセージを追加した結果。`closed` は、お問い合わせが解決済み・クローズで送れなかった */
export type AddUserMessageResult = "sent" | "closed" | "not-found";

/**
 * お問い合わせを終えた結果。`already-closed` は、すでに解決済み・クローズになっていて変えなかった
 * （`current` は今の状態。同じ操作の送り直しや、運営が先に終えた場合）
 */
export type CloseInquiryResult =
  | { status: "closed" }
  | { status: "already-closed"; current: InquiryClosedStatus }
  | { status: "not-found" };

/**
 * お問い合わせの保存先。実装は `src/features/inquiries/infrastructure/inquiryRepository.ts`
 */
export interface InquiryRepository {
  /**
   * お問い合わせを作り、最初のメッセージ（`body`）を追加して、お問い合わせの ID を返す。
   * ユーザーの返信を待っているお問い合わせ（解決済み・クローズを除く）が `maxAwaiting` 件に達していれば、
   * 作らずに null。上限の判定と追加は 1 つの batch の文の中で行う
   */
  createWithinLimit(
    userId: string,
    body: string,
    maxAwaiting: number,
  ): Promise<string | null>;
  /**
   * ユーザーのお問い合わせに、続きのメッセージを追加する。お問い合わせが見つからない、または
   * そのユーザーのものでなければ `not-found`、解決済み・クローズなら `closed` で、追加しない。
   * 持ち主と状態の確認は書き込みの文の中で行う。
   * 追加したら、同じ batch で、そのお問い合わせへの返信を知らせる未対応の通知
   * （`inquiry_replied`）を完了にする
   */
  addUserMessage(
    inquiryId: string,
    userId: string,
    body: string,
  ): Promise<AddUserMessageResult>;
  /**
   * ユーザーのお問い合わせを、お問い合わせたユーザーとして解決済み・クローズにする。やりとりを
   * 続けているお問い合わせだけを変え、持ち主と状態の確認は UPDATE の文の中で行う。
   * 変えたときは、同じ batch で、そのお問い合わせへの返信を知らせる未対応の通知（`inquiry_replied`）を
   * 完了にする（送り直しでは通知を変えない）
   */
  closeByUser(
    inquiryId: string,
    userId: string,
    status: InquiryClosedStatus,
  ): Promise<CloseInquiryResult>;
}
