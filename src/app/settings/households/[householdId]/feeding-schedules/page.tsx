import { FeedingSchedulesPage } from "@/features/feeding-schedules/presentation/FeedingSchedulesPage";
import { pageMeta } from "@/features/shared/pageMeta";

export const meta = pageMeta({ title: "ごはんの時間" });

type PageProps = { params: { householdId: string } };

export default function Page({ params }: PageProps) {
  const { householdId } = params;
  return <FeedingSchedulesPage householdId={householdId} />;
}
