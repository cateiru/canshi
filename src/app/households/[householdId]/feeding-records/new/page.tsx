import type { Metadata } from "next";
import { HouseholdFeedingRecordPage } from "@/features/feeding-records/presentation/HouseholdFeedingRecordPage";

export const metadata: Metadata = { title: "ごはんを記録する" };

type PageProps = {
  params: Promise<{ householdId: string }>;
};

export default async function Page({ params }: PageProps) {
  const { householdId } = await params;
  return <HouseholdFeedingRecordPage householdId={householdId} />;
}
