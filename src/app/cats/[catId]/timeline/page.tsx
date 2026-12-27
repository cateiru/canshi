import type { Metadata } from "next";
import { parseCursorPage } from "@/features/graphql/presentation/client/cursorPage";
import { TimelinePage } from "@/features/timeline/presentation/TimelinePage";

export const metadata: Metadata = { title: "タイムライン" };

type PageProps = {
  params: Promise<{ catId: string }>;
  searchParams: Promise<{
    ym?: string | string[];
    date?: string | string[];
    after?: string | string[];
    before?: string | string[];
  }>;
};

export default async function Page({ params, searchParams }: PageProps) {
  const { catId } = await params;
  const { ym, date, ...position } = await searchParams;
  return (
    <TimelinePage
      key={catId}
      catId={catId}
      ym={ym}
      date={date}
      page={parseCursorPage(position)}
    />
  );
}
