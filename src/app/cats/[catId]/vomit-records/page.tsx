import type { Metadata } from "next";
import { parseCursorPage } from "@/features/graphql/presentation/client/cursorPage";
import { VomitRecordsPage } from "@/features/vomit-records/presentation/VomitRecordsPage";

export const metadata: Metadata = { title: "嘔吐記録" };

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
  return <VomitRecordsPage key={catId} catId={catId} page={page} />;
}
