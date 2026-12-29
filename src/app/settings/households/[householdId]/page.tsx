import { HouseholdPage } from "@/presentation/households/HouseholdPage";
import { pageMeta } from "@/presentation/shared/pageMeta";

export const meta = pageMeta({ title: "家の設定" });

type PageProps = { params: { householdId: string } };

export default function Page({ params }: PageProps) {
  const { householdId } = params;
  return <HouseholdPage key={householdId} householdId={householdId} />;
}
