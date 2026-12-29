import { parseCursorPage } from "@/presentation/graphql/client/cursorPage";
import { useSearchParamsRecord } from "@/presentation/navigation/router";
import { NotificationsPage } from "@/presentation/notifications/NotificationsPage";
import { pageMeta } from "@/presentation/shared/pageMeta";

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
