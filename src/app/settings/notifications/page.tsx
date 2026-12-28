import { NotificationSettingsPage } from "@/features/notifications/presentation/NotificationSettingsPage";
import { pageMeta } from "@/features/shared/pageMeta";

export const meta = pageMeta({ title: "通知設定" });

export default function Page() {
  return <NotificationSettingsPage />;
}
