import type { Metadata } from "next";
import { EditMedicationDosePage } from "@/features/medications/presentation/EditMedicationDosePage";

export const metadata: Metadata = { title: "投薬実績を編集する" };

type PageProps = {
  params: Promise<{ catId: string; medicationId: string; doseId: string }>;
};

export default async function Page({ params }: PageProps) {
  const { catId, medicationId, doseId } = await params;
  return (
    <EditMedicationDosePage
      key={doseId}
      catId={catId}
      medicationId={medicationId}
      doseId={doseId}
    />
  );
}
