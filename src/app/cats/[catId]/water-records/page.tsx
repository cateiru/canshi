import type { Metadata } from "next";
import { parseCursorPage } from "@/features/graphql/presentation/client/cursorPage";
import { WaterRecordsPage } from "@/features/water-records/presentation/WaterRecordsPage";

export const metadata: Metadata = { title: "水の記録" };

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
  return <WaterRecordsPage key={catId} catId={catId} page={page} />;
}
