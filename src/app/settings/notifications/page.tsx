import { pageMeta } from "@/features/shared/pageMeta";
import { NotificationSettingsPage } from "@/presentation/notifications/NotificationSettingsPage";

export const meta = pageMeta({ title: "通知設定" });

export default function Page() {
  return <NotificationSettingsPage />;
}
