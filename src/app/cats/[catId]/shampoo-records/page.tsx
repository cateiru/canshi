import type { Metadata } from "next";
import { parseCursorPage } from "@/features/graphql/presentation/client/cursorPage";
import { ShampooRecordsPage } from "@/features/shampoo-records/presentation/ShampooRecordsPage";

export const metadata: Metadata = { title: "シャンプー記録" };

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
  return <ShampooRecordsPage key={catId} catId={catId} page={page} />;
}
