import { useSearchParamsRecord } from "@/features/navigation/router";
import { pageMeta } from "@/features/shared/pageMeta";
import { NewCatPage } from "@/presentation/cats/NewCatPage";

export const meta = pageMeta({ title: "ねこを登録する" });

export default function Page() {
  const { householdId } = useSearchParamsRecord();
  return (
    <NewCatPage
      householdId={typeof householdId === "string" ? householdId : undefined}
    />
  );
}
