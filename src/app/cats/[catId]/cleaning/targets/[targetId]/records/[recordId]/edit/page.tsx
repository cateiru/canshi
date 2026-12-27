import type { Metadata } from "next";
import { EditCleaningRecordPage } from "@/features/cleaning/presentation/EditCleaningRecordPage";

export const metadata: Metadata = { title: "掃除の記録を編集する" };

type PageProps = {
  params: Promise<{ catId: string; targetId: string; recordId: string }>;
};

export default async function Page({ params }: PageProps) {
  const { catId, targetId, recordId } = await params;
  return (
    <EditCleaningRecordPage
      key={recordId}
      catId={catId}
      targetId={targetId}
      recordId={recordId}
    />
  );
}
