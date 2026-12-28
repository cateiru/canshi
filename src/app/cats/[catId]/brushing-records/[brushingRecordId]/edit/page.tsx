import { EditBrushingRecordPage } from "@/features/brushing-records/presentation/EditBrushingRecordPage";
import { pageMeta } from "@/features/shared/pageMeta";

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
