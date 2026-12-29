import { Badge, type BadgeColor } from "@/components/ui";
import type { InquiryDisplayStatus } from "@/domain/inquiries/inquiry";
import { INQUIRY_STATUS_LABEL } from "@/domain/inquiries/labels";

const STATUS_COLOR: Record<InquiryDisplayStatus, BadgeColor> = {
  awaiting: "info",
  replied: "success",
  resolved: "accent",
  closed: "accent",
};

type InquiryStatusBadgeProps = { status: InquiryDisplayStatus };

/** お問い合わせの状態（返信待ち・返信あり・解決済み・クローズ）のバッジ */
export function InquiryStatusBadge({ status }: InquiryStatusBadgeProps) {
  return (
    <Badge color={STATUS_COLOR[status]}>{INQUIRY_STATUS_LABEL[status]}</Badge>
  );
}
