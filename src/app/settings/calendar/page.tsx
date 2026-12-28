import type { Metadata } from "next";
import { CalendarFeedSettingsPage } from "@/features/calendar-feeds/presentation/CalendarFeedSettingsPage";

export const metadata: Metadata = { title: "カレンダー連携" };

export default function Page() {
  return <CalendarFeedSettingsPage />;
}
