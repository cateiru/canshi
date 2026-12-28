import { AccountSettingsPage } from "@/features/auth/presentation/AccountSettingsPage";
import { pageMeta } from "@/features/shared/pageMeta";

export const meta = pageMeta({ title: "アカウント設定" });

export default function Page() {
  return <AccountSettingsPage />;
}
