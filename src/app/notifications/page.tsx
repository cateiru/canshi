import { parseCursorPage } from "@/features/graphql/presentation/client/cursorPage";
import { useSearchParamsRecord } from "@/features/navigation/router";
import { NotificationsPage } from "@/features/notifications/presentation/NotificationsPage";
import { pageMeta } from "@/features/shared/pageMeta";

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
