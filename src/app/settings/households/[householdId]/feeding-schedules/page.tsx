import { pageMeta } from "@/features/shared/pageMeta";
import { FeedingSchedulesPage } from "@/presentation/feeding-schedules/FeedingSchedulesPage";

export const meta = pageMeta({ title: "ごはんの時間" });

type PageProps = { params: { householdId: string } };

export default function Page({ params }: PageProps) {
  const { householdId } = params;
  return <FeedingSchedulesPage householdId={householdId} />;
}
