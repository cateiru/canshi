import { FeedingPresetsPage } from "@/features/feeding-presets/presentation/FeedingPresetsPage";
import { useSearchParamsRecord } from "@/features/navigation/router";
import { pageMeta } from "@/features/shared/pageMeta";

export const meta = pageMeta({ title: "ごはんプリセット一覧" });

export default function Page() {
  const { householdId } = useSearchParamsRecord();
  return <FeedingPresetsPage householdId={householdId} />;
}
