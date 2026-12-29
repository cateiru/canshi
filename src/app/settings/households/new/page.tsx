import { NewHouseholdPage } from "@/presentation/households/NewHouseholdPage";
import { useSearchParamsRecord } from "@/presentation/navigation/router";
import { pageMeta } from "@/presentation/shared/pageMeta";

export const meta = pageMeta({ title: "家を作成する" });

export default function Page() {
  const { from } = useSearchParamsRecord();
  return (
    <NewHouseholdPage destination={from === "cats" ? "cats" : "settings"} />
  );
}
