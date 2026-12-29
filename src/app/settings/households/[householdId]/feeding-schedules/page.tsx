import { FeedingSchedulesPage } from "@/presentation/feeding-schedules/FeedingSchedulesPage";
import { pageMeta } from "@/presentation/shared/pageMeta";

export const meta = pageMeta({ title: "ごはんの時間" });

type PageProps = { params: { householdId: string } };

export default function Page({ params }: PageProps) {
  const { householdId } = params;
  return <FeedingSchedulesPage householdId={householdId} />;
}
