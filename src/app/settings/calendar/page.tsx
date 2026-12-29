import { pageMeta } from "@/features/shared/pageMeta";
import { CalendarFeedSettingsPage } from "@/presentation/calendar-feeds/CalendarFeedSettingsPage";

export const meta = pageMeta({ title: "カレンダー連携" });

export default function Page() {
  return <CalendarFeedSettingsPage />;
}
