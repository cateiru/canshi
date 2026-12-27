import type { Metadata } from "next";
import { NewMedicationDosePage } from "@/features/medications/presentation/NewMedicationDosePage";

export const metadata: Metadata = { title: "投薬実績を記録する" };

type PageProps = {
  params: Promise<{ catId: string; medicationId: string }>;
};

export default async function Page({ params }: PageProps) {
  const { catId, medicationId } = await params;
  return (
    <NewMedicationDosePage
      key={medicationId}
      catId={catId}
      medicationId={medicationId}
    />
  );
}
