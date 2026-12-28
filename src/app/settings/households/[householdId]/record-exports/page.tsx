import type { Metadata } from "next";
import { RecordExportsPage } from "@/features/record-exports/presentation/RecordExportsPage";

type PageProps = { params: Promise<{ householdId: string }> };

export const metadata: Metadata = { title: "記録の出力" };

export default async function Page({ params }: PageProps) {
  const { householdId } = await params;
  return <RecordExportsPage householdId={householdId} />;
}
