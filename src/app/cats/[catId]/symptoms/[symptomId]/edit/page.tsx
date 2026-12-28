import { pageMeta } from "@/features/shared/pageMeta";
import { EditSymptomPage } from "@/features/symptoms/presentation/EditSymptomPage";

export const meta = pageMeta({ title: "症状記録を編集する" });

type PageProps = {
  params: { catId: string; symptomId: string };
};

export default function Page({ params }: PageProps) {
  const { catId, symptomId } = params;
  return (
    <EditSymptomPage key={symptomId} catId={catId} symptomId={symptomId} />
  );
}
