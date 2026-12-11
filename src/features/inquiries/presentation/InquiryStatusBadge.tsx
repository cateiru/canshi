import { Badge, type BadgeColor } from "@/components/ui";
import {
  type Inquiry,
  type InquiryDisplayStatus,
  inquiryDisplayStatus,
} from "../domain/inquiry";
import { INQUIRY_STATUS_LABEL } from "../domain/labels";

const STATUS_COLOR: Record<InquiryDisplayStatus, BadgeColor> = {
  awaiting: "info",
  replied: "success",
  resolved: "accent",
  closed: "accent",
};

type InquiryStatusBadgeProps = {
  inquiry: Pick<Inquiry, "status" | "lastMessageSender">;
};

/** お問い合わせの状態（返信待ち・返信あり・解決済み・クローズ）のバッジ */
export function InquiryStatusBadge({ inquiry }: InquiryStatusBadgeProps) {
  const status = inquiryDisplayStatus(inquiry);
  return (
    <Badge color={STATUS_COLOR[status]}>{INQUIRY_STATUS_LABEL[status]}</Badge>
  );
}
