import type { Metadata } from "next";
import { EditMedicationPage } from "@/features/medications/presentation/EditMedicationPage";

export const metadata: Metadata = { title: "服薬予定を編集する" };

type PageProps = {
  params: Promise<{ catId: string; medicationId: string }>;
};

export default async function Page({ params }: PageProps) {
  const { catId, medicationId } = await params;
  return (
    <EditMedicationPage
      key={medicationId}
      catId={catId}
      medicationId={medicationId}
    />
  );
}
