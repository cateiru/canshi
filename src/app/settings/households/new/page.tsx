import { useSearchParamsRecord } from "@/features/navigation/router";
import { pageMeta } from "@/features/shared/pageMeta";
import { NewHouseholdPage } from "@/presentation/households/NewHouseholdPage";

export const meta = pageMeta({ title: "家を作成する" });

export default function Page() {
  const { from } = useSearchParamsRecord();
  return (
    <NewHouseholdPage destination={from === "cats" ? "cats" : "settings"} />
  );
}
