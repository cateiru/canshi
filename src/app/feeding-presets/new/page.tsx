import { NewFeedingPresetPage } from "@/features/feeding-presets/presentation/NewFeedingPresetPage";
import { useSearchParamsRecord } from "@/features/navigation/router";
import { pageMeta } from "@/features/shared/pageMeta";

export const meta = pageMeta({ title: "ごはんプリセットを登録する" });

export default function Page() {
  const { householdId } = useSearchParamsRecord();
  return <NewFeedingPresetPage householdId={householdId} />;
}
