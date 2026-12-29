import { FeedingPresetsPage } from "@/presentation/feeding-presets/FeedingPresetsPage";
import { useSearchParamsRecord } from "@/presentation/navigation/router";
import { pageMeta } from "@/presentation/shared/pageMeta";

export const meta = pageMeta({ title: "ごはんプリセット一覧" });

export default function Page() {
  const { householdId } = useSearchParamsRecord();
  return <FeedingPresetsPage householdId={householdId} />;
}
