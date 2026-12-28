import type { Metadata } from "next";
import { NotificationSettingsPage } from "@/features/notifications/presentation/NotificationSettingsPage";

export const metadata: Metadata = { title: "通知設定" };

export default function Page() {
  return <NotificationSettingsPage />;
}
