import { pageMeta } from "@/features/shared/pageMeta";
import { NewMedicationPage } from "@/presentation/medications/NewMedicationPage";

export const meta = pageMeta({ title: "服薬予定を登録する" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  return <NewMedicationPage key={catId} catId={catId} />;
}
