import type { Metadata } from "next";
import { NewMedicationPage } from "@/features/medications/presentation/NewMedicationPage";

export const metadata: Metadata = { title: "服薬予定を登録する" };

type PageProps = {
  params: Promise<{ catId: string }>;
};

export default async function Page({ params }: PageProps) {
  const { catId } = await params;
  return <NewMedicationPage key={catId} catId={catId} />;
}
