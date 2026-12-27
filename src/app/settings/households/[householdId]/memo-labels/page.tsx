import type { Metadata } from "next";
import { MemoLabelsPage } from "@/features/memo-records/presentation/MemoLabelsPage";

export const metadata: Metadata = { title: "メモのラベル" };

type PageProps = {
  params: Promise<{ householdId: string }>;
};

export default async function Page({ params }: PageProps) {
  const { householdId } = await params;
  return <MemoLabelsPage key={householdId} householdId={householdId} />;
}
