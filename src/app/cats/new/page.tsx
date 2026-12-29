import { NewCatPage } from "@/presentation/cats/NewCatPage";
import { useSearchParamsRecord } from "@/presentation/navigation/router";
import { pageMeta } from "@/presentation/shared/pageMeta";

export const meta = pageMeta({ title: "ねこを登録する" });

export default function Page() {
  const { householdId } = useSearchParamsRecord();
  return (
    <NewCatPage
      householdId={typeof householdId === "string" ? householdId : undefined}
    />
  );
}
