import { NewMedicationDosePage } from "@/presentation/medications/NewMedicationDosePage";
import { pageMeta } from "@/presentation/shared/pageMeta";

export const meta = pageMeta({ title: "投薬実績を記録する" });

type PageProps = {
  params: { catId: string; medicationId: string };
};

export default function Page({ params }: PageProps) {
  const { catId, medicationId } = params;
  return (
    <NewMedicationDosePage
      key={medicationId}
      catId={catId}
      medicationId={medicationId}
    />
  );
}
