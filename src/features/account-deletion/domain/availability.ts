import type { User } from "@/db/schema";

/**
 * ユーザーが、自分のアカウントを削除できるか。利用規約の退会の決まり（お問い合わせで申し出る）と食い違わないよう、
 * 規約の改定の適用を始めるまでは、管理者（`users.role`、管理画面で付け替える）だけが試せるようにする。
 * 適用を始めたら、この制限ごと外してすべてのユーザーに公開する（#1053）
 */
export function canDeleteAccount({ role }: Pick<User, "role">): boolean {
  return role === "admin";
}
