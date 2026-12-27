import type { Metadata } from "next";
import { parseCursorPage } from "@/features/graphql/presentation/client/cursorPage";
import { MemoRecordsPage } from "@/features/memo-records/presentation/MemoRecordsPage";

export const metadata: Metadata = { title: "メモ" };

type PageProps = {
  params: Promise<{ catId: string }>;
  searchParams: Promise<{
    /** 絞り込むラベルの ID */
    label?: string | string[];
    after?: string | string[];
    before?: string | string[];
  }>;
};

export default async function Page({ params, searchParams }: PageProps) {
  const { catId } = await params;
  const { label, ...position } = await searchParams;
  return (
    <MemoRecordsPage
      key={catId}
      catId={catId}
      labelId={typeof label === "string" && label ? label : undefined}
      page={parseCursorPage(position)}
    />
  );
}
