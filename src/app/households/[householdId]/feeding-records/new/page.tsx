import { HouseholdFeedingRecordPage } from "@/features/feeding-records/presentation/HouseholdFeedingRecordPage";
import { pageMeta } from "@/features/shared/pageMeta";

export const meta = pageMeta({ title: "ごはんを記録する" });

type PageProps = {
  params: { householdId: string };
};

export default function Page({ params }: PageProps) {
  const { householdId } = params;
  return <HouseholdFeedingRecordPage householdId={householdId} />;
}
