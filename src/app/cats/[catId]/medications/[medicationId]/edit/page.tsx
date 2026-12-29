import { EditMedicationPage } from "@/presentation/medications/EditMedicationPage";
import { pageMeta } from "@/presentation/shared/pageMeta";

export const meta = pageMeta({ title: "服薬予定を編集する" });

type PageProps = {
  params: { catId: string; medicationId: string };
};

export default function Page({ params }: PageProps) {
  const { catId, medicationId } = params;
  return (
    <EditMedicationPage
      key={medicationId}
      catId={catId}
      medicationId={medicationId}
    />
  );
}
