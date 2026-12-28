import type { Metadata } from "next";
import { parseCursorPage } from "@/features/graphql/presentation/client/cursorPage";
import { NotificationsPage } from "@/features/notifications/presentation/NotificationsPage";

export const metadata: Metadata = { title: "通知センター" };

type PageProps = {
  searchParams: Promise<{
    catId?: string | string[];
    after?: string | string[];
    before?: string | string[];
  }>;
};

export default async function Page({ searchParams }: PageProps) {
  const { catId, ...position } = await searchParams;
  return (
    <NotificationsPage
      catId={(Array.isArray(catId) ? catId[0] : catId) || undefined}
      page={parseCursorPage(position)}
    />
  );
}
