import { CalendarFeedSettingsPage } from "@/features/calendar-feeds/presentation/CalendarFeedSettingsPage";
import { pageMeta } from "@/features/shared/pageMeta";

export const meta = pageMeta({ title: "カレンダー連携" });

export default function Page() {
  return <CalendarFeedSettingsPage />;
}
