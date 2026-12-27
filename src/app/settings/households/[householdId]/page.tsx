import type { Metadata } from "next";
import { HouseholdPage } from "@/features/households/presentation/HouseholdPage";

export const metadata: Metadata = { title: "家の設定" };

type PageProps = { params: Promise<{ householdId: string }> };

export default async function Page({ params }: PageProps) {
  const { householdId } = await params;
  return <HouseholdPage key={householdId} householdId={householdId} />;
}
