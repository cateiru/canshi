import type { Metadata } from "next";
import { CleaningRecordsPage } from "@/features/cleaning/presentation/CleaningRecordsPage";
import { parseCursorPage } from "@/features/graphql/presentation/client/cursorPage";

export const metadata: Metadata = { title: "実施記録" };

type PageProps = {
  params: Promise<{ catId: string; targetId: string }>;
  searchParams: Promise<{
    after?: string | string[];
    before?: string | string[];
  }>;
};

export default async function Page({ params, searchParams }: PageProps) {
  const { catId, targetId } = await params;
  const page = parseCursorPage(await searchParams);
  return (
    <CleaningRecordsPage
      key={targetId}
      catId={catId}
      targetId={targetId}
      page={page}
    />
  );
}
