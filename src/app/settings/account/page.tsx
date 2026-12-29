import { AccountSettingsPage } from "@/presentation/auth/AccountSettingsPage";
import { pageMeta } from "@/presentation/shared/pageMeta";

export const meta = pageMeta({ title: "アカウント設定" });

export default function Page() {
  return <AccountSettingsPage />;
}
