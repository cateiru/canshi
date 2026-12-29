import { pageMeta } from "@/features/shared/pageMeta";
import { EditBrushingRecordPage } from "@/presentation/brushing-records/EditBrushingRecordPage";

export const meta = pageMeta({ title: "ブラッシング記録を編集する" });

type PageProps = {
  params: { catId: string; brushingRecordId: string };
};

export default function Page({ params }: PageProps) {
  const { catId, brushingRecordId } = params;
  return (
    <EditBrushingRecordPage
      key={brushingRecordId}
      catId={catId}
      brushingRecordId={brushingRecordId}
    />
  );
}
