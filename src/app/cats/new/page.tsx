import { NewCatPage } from "@/features/cats/presentation/NewCatPage";
import { useSearchParamsRecord } from "@/features/navigation/router";
import { pageMeta } from "@/features/shared/pageMeta";

export const meta = pageMeta({ title: "ねこを登録する" });

export default function Page() {
  const { householdId } = useSearchParamsRecord();
  return (
    <NewCatPage
      householdId={typeof householdId === "string" ? householdId : undefined}
    />
  );
}
