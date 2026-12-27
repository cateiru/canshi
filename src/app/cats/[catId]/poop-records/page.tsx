import type { Metadata } from "next";
import { parseCursorPage } from "@/features/graphql/presentation/client/cursorPage";
import { PoopRecordsPage } from "@/features/poop-records/presentation/PoopRecordsPage";

export const metadata: Metadata = { title: "うんち記録" };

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
  return <PoopRecordsPage key={catId} catId={catId} page={page} />;
}
