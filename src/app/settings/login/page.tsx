import { redirectLoader } from "@/presentation/navigation/redirectLoader";

/** ログイン設定はアカウント設定にまとめたため、以前の URL を開いたときはアカウント設定へ移す */
export const clientLoader = redirectLoader("/settings/account");

export default function LoginSettingsPage() {
  return null;
}
