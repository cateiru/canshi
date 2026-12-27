import type { Metadata } from "next";
import { FeedingSchedulesPage } from "@/features/feeding-schedules/presentation/FeedingSchedulesPage";

export const metadata: Metadata = { title: "ごはんの時間" };

type PageProps = { params: Promise<{ householdId: string }> };

export default async function Page({ params }: PageProps) {
  const { householdId } = await params;
  return <FeedingSchedulesPage householdId={householdId} />;
}
