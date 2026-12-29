import { EditMedicationDosePage } from "@/presentation/medications/EditMedicationDosePage";
import { pageMeta } from "@/presentation/shared/pageMeta";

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
