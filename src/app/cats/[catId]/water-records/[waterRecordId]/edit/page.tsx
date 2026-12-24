import type { Metadata } from "next";
import { EditWaterRecordPage } from "@/features/water-records/presentation/EditWaterRecordPage";

export const metadata: Metadata = { title: "水の記録を編集する" };

type PageProps = {
  params: Promise<{ catId: string; waterRecordId: string }>;
};

export default async function Page({ params }: PageProps) {
  const { catId, waterRecordId } = await params;
  return (
    <EditWaterRecordPage
      key={waterRecordId}
      catId={catId}
      waterRecordId={waterRecordId}
    />
  );
}
