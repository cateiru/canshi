import type { Metadata } from "next";
import { BrushingRecordsPage } from "@/features/brushing-records/presentation/BrushingRecordsPage";
import { parseCursorPage } from "@/features/graphql/presentation/client/cursorPage";

export const metadata: Metadata = { title: "ブラッシング記録" };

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
  return <BrushingRecordsPage key={catId} catId={catId} page={page} />;
}
