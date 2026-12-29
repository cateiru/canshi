import { useSearchParamsRecord } from "@/features/navigation/router";
import { pageMeta } from "@/features/shared/pageMeta";
import { FeedingPresetsPage } from "@/presentation/feeding-presets/FeedingPresetsPage";

export const meta = pageMeta({ title: "ごはんプリセット一覧" });

export default function Page() {
  const { householdId } = useSearchParamsRecord();
  return <FeedingPresetsPage householdId={householdId} />;
}
