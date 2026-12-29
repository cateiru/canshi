import { useSearchParamsRecord } from "@/features/navigation/router";
import { pageMeta } from "@/features/shared/pageMeta";
import { NewFeedingPresetPage } from "@/presentation/feeding-presets/NewFeedingPresetPage";

export const meta = pageMeta({ title: "ごはんプリセットを登録する" });

export default function Page() {
  const { householdId } = useSearchParamsRecord();
  return <NewFeedingPresetPage householdId={householdId} />;
}
