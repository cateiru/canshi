import { pageMeta } from "@/features/shared/pageMeta";
import { NewWeightRecordPage } from "@/features/weight-records/presentation/NewWeightRecordPage";

export const meta = pageMeta({ title: "体重を記録する" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  return <NewWeightRecordPage key={catId} catId={catId} />;
}
