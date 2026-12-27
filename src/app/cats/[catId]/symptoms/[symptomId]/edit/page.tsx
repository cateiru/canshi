import type { Metadata } from "next";
import { EditSymptomPage } from "@/features/symptoms/presentation/EditSymptomPage";

export const metadata: Metadata = { title: "症状記録を編集する" };

type PageProps = {
  params: Promise<{ catId: string; symptomId: string }>;
};

export default async function Page({ params }: PageProps) {
  const { catId, symptomId } = await params;
  return (
    <EditSymptomPage key={symptomId} catId={catId} symptomId={symptomId} />
  );
}
