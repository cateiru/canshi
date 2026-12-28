import { NewHouseholdPage } from "@/features/households/presentation/NewHouseholdPage";
import { useSearchParamsRecord } from "@/features/navigation/router";
import { pageMeta } from "@/features/shared/pageMeta";

export const meta = pageMeta({ title: "家を作成する" });

export default function Page() {
  const { from } = useSearchParamsRecord();
  return (
    <NewHouseholdPage destination={from === "cats" ? "cats" : "settings"} />
  );
}
