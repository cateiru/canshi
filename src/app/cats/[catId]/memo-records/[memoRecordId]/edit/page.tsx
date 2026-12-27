import type { Metadata } from "next";
import { EditMemoRecordPage } from "@/features/memo-records/presentation/EditMemoRecordPage";

export const metadata: Metadata = { title: "メモを編集する" };

type PageProps = {
  params: Promise<{ catId: string; memoRecordId: string }>;
};

export default async function Page({ params }: PageProps) {
  const { catId, memoRecordId } = await params;
  return (
    <EditMemoRecordPage
      key={memoRecordId}
      catId={catId}
      memoRecordId={memoRecordId}
    />
  );
}
