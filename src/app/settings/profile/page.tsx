import { redirectLoader } from "@/presentation/navigation/redirectLoader";

/** プロフィール設定はアカウント設定へまとめたため、以前の URL を開いたときはプロフィールの編集ページへ移す */
export const clientLoader = redirectLoader("/settings/account/profile");

export default function ProfileSettingsPage() {
  return null;
}
