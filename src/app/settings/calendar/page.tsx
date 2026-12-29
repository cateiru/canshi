import { CalendarFeedSettingsPage } from "@/presentation/calendar-feeds/CalendarFeedSettingsPage";
import { pageMeta } from "@/presentation/shared/pageMeta";

export const meta = pageMeta({ title: "カレンダー連携" });

export default function Page() {
  return <CalendarFeedSettingsPage />;
}
