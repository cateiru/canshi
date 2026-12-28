import { NewMedicationPage } from "@/features/medications/presentation/NewMedicationPage";
import { pageMeta } from "@/features/shared/pageMeta";

export const meta = pageMeta({ title: "服薬予定を登録する" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  return <NewMedicationPage key={catId} catId={catId} />;
}
