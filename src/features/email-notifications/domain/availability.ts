import type { User } from "@/db/schema";

/**
 * メールでの通知を使えるユーザーの権限（`users.role`、管理画面で付け替える）。メールでの通知は、
 * 2026-12-28 に適用を始めるプライバシーポリシーの改定（`src/features/legal/privacyAmendments.tsx`）で
 * お知らせした機能のため、それまでは管理者だけが試せるようにする。
 * 適用を始めたら、この制限ごと外してすべてのユーザーに公開する
 */
export const EMAIL_NOTIFICATION_ROLES: readonly [
  User["role"],
  ...User["role"][],
] = ["admin"];

/** ユーザーが、メールでの通知を使えるか（設定の表示・変更、メールの送信） */
export function canUseEmailNotifications(role: User["role"]): boolean {
  return EMAIL_NOTIFICATION_ROLES.includes(role);
}
