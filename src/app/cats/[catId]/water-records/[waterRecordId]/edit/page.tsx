import { pageMeta } from "@/features/shared/pageMeta";
import { EditWaterRecordPage } from "@/features/water-records/presentation/EditWaterRecordPage";

export const meta = pageMeta({ title: "水の記録を編集する" });

type PageProps = {
  params: { catId: string; waterRecordId: string };
};

export default function Page({ params }: PageProps) {
  const { catId, waterRecordId } = params;
  return (
    <EditWaterRecordPage
      key={waterRecordId}
      catId={catId}
      waterRecordId={waterRecordId}
    />
  );
}
