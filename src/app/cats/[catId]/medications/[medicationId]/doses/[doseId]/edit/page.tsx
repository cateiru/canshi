import { EditMedicationDosePage } from "@/features/medications/presentation/EditMedicationDosePage";
import { pageMeta } from "@/features/shared/pageMeta";

export const meta = pageMeta({ title: "投薬実績を編集する" });

type PageProps = {
  params: { catId: string; medicationId: string; doseId: string };
};

export default function Page({ params }: PageProps) {
  const { catId, medicationId, doseId } = params;
  return (
    <EditMedicationDosePage
      key={doseId}
      catId={catId}
      medicationId={medicationId}
      doseId={doseId}
    />
  );
}
