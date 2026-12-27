import type { Metadata } from "next";
import { EditVomitRecordPage } from "@/features/vomit-records/presentation/EditVomitRecordPage";

export const metadata: Metadata = { title: "嘔吐記録を編集する" };

type PageProps = {
  params: Promise<{ catId: string; vomitRecordId: string }>;
};

export default async function Page({ params }: PageProps) {
  const { catId, vomitRecordId } = await params;
  return (
    <EditVomitRecordPage
      key={vomitRecordId}
      catId={catId}
      vomitRecordId={vomitRecordId}
    />
  );
}
