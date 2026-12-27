import { HouseholdPage } from "@/features/households/presentation/HouseholdPage";
import { pageMeta } from "@/features/shared/pageMeta";

export const meta = pageMeta({ title: "家の設定" });

type PageProps = { params: { householdId: string } };

export default function Page({ params }: PageProps) {
  const { householdId } = params;
  return <HouseholdPage key={householdId} householdId={householdId} />;
}
