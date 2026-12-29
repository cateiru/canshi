import { NewMedicationPage } from "@/presentation/medications/NewMedicationPage";
import { pageMeta } from "@/presentation/shared/pageMeta";

export const meta = pageMeta({ title: "服薬予定を登録する" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  return <NewMedicationPage key={catId} catId={catId} />;
}
