import { EditBrushingRecordPage } from "@/presentation/brushing-records/EditBrushingRecordPage";
import { pageMeta } from "@/presentation/shared/pageMeta";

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
