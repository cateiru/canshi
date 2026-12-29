import { pageMeta } from "@/features/shared/pageMeta";
import { AccountSettingsPage } from "@/presentation/auth/AccountSettingsPage";

export const meta = pageMeta({ title: "アカウント設定" });

export default function Page() {
  return <AccountSettingsPage />;
}
