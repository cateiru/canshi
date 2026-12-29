import { pageMeta } from "@/presentation/shared/pageMeta";
import { EditSymptomPage } from "@/presentation/symptoms/EditSymptomPage";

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
