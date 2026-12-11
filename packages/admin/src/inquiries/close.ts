import { INQUIRY_CLOSED_STATUSES, type InquiryClosedStatus } from "../models";

/**
 * お問い合わせを終える入力（`POST /api/inquiries/:inquiryId/close` の JSON）を読む。
 * 状態が解決済み・クローズのどちらでもなければ null
 */
export function parseCloseInquiry(value: unknown): InquiryClosedStatus | null {
  const { status } =
    typeof value === "object" && value !== null
      ? (value as Record<string, unknown>)
      : {};
  return (
    INQUIRY_CLOSED_STATUSES.find((candidate) => candidate === status) ?? null
  );
}
