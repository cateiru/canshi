import type { Metadata } from "next";
import { EditBrushingRecordPage } from "@/features/brushing-records/presentation/EditBrushingRecordPage";

export const metadata: Metadata = { title: "ブラッシング記録を編集する" };

type PageProps = {
  params: Promise<{ catId: string; brushingRecordId: string }>;
};

export default async function Page({ params }: PageProps) {
  const { catId, brushingRecordId } = await params;
  return (
    <EditBrushingRecordPage
      key={brushingRecordId}
      catId={catId}
      brushingRecordId={brushingRecordId}
    />
  );
}
