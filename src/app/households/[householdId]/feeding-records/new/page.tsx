import { HouseholdFeedingRecordPage } from "@/presentation/feeding-records/HouseholdFeedingRecordPage";
import { pageMeta } from "@/presentation/shared/pageMeta";

export const meta = pageMeta({ title: "ごはんを記録する" });

type PageProps = {
  params: { householdId: string };
};

export default function Page({ params }: PageProps) {
  const { householdId } = params;
  return <HouseholdFeedingRecordPage householdId={householdId} />;
}
