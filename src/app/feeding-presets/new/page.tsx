import { NewFeedingPresetPage } from "@/presentation/feeding-presets/NewFeedingPresetPage";
import { useSearchParamsRecord } from "@/presentation/navigation/router";
import { pageMeta } from "@/presentation/shared/pageMeta";

export const meta = pageMeta({ title: "ごはんプリセットを登録する" });

export default function Page() {
  const { householdId } = useSearchParamsRecord();
  return <NewFeedingPresetPage householdId={householdId} />;
}
