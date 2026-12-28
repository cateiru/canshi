import { pageMeta } from "@/features/shared/pageMeta";
import { EditWeightRecordPage } from "@/features/weight-records/presentation/EditWeightRecordPage";

export const meta = pageMeta({ title: "体重記録を編集する" });

type PageProps = {
  params: { catId: string; weightRecordId: string };
};

export default function Page({ params }: PageProps) {
  const { catId, weightRecordId } = params;
  return (
    <EditWeightRecordPage
      key={weightRecordId}
      catId={catId}
      weightRecordId={weightRecordId}
    />
  );
}
