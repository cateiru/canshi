import type { Metadata } from "next";
import { FeedingRecordsPage } from "@/features/feeding-records/presentation/FeedingRecordsPage";
import { parseCursorPage } from "@/features/graphql/presentation/client/cursorPage";

export const metadata: Metadata = { title: "ごはん記録" };

type PageProps = {
  params: Promise<{ catId: string }>;
  searchParams: Promise<{
    after?: string | string[];
    before?: string | string[];
  }>;
};

export default async function Page({ params, searchParams }: PageProps) {
  const { catId } = await params;
  const page = parseCursorPage(await searchParams);
  return <FeedingRecordsPage key={catId} catId={catId} page={page} />;
}
