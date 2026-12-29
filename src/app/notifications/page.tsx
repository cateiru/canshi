import { useSearchParamsRecord } from "@/features/navigation/router";
import { pageMeta } from "@/features/shared/pageMeta";
import { parseCursorPage } from "@/presentation/graphql/client/cursorPage";
import { NotificationsPage } from "@/presentation/notifications/NotificationsPage";

export const meta = pageMeta({ title: "通知センター" });

export default function Page() {
  const { catId, ...position } = useSearchParamsRecord();
  return (
    <NotificationsPage
      catId={(Array.isArray(catId) ? catId[0] : catId) || undefined}
      page={parseCursorPage(position)}
    />
  );
}
