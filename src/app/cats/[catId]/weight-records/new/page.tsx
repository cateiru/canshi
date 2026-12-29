import { pageMeta } from "@/presentation/shared/pageMeta";
import { NewWeightRecordPage } from "@/presentation/weight-records/NewWeightRecordPage";

export const meta = pageMeta({ title: "体重を記録する" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  return <NewWeightRecordPage key={catId} catId={catId} />;
}
