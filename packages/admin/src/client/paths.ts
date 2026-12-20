import { segment } from "./api";

/** ユーザーの詳細ページのパス */
export function userPath(userId: string) {
  return `/users/${segment(userId)}`;
}

/** 家の詳細ページのパス */
export function householdPath(householdId: string) {
  return `/households/${segment(householdId)}`;
}

/** お問い合わせの詳細ページのパス */
export function inquiryPath(inquiryId: string) {
  return `/inquiries/${segment(inquiryId)}`;
}

/** 送ったお知らせの一覧のページのパス（API のパスも同じ） */
export const ANNOUNCEMENTS_PATH = "/announcements";

/** 送ったお知らせの詳細ページのパス */
export function announcementPath(announcementId: string) {
  return `${ANNOUNCEMENTS_PATH}/${segment(announcementId)}`;
}
