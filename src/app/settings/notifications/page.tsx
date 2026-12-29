import { NotificationSettingsPage } from "@/presentation/notifications/NotificationSettingsPage";
import { pageMeta } from "@/presentation/shared/pageMeta";

export const meta = pageMeta({ title: "通知設定" });

export default function Page() {
  return <NotificationSettingsPage />;
}
