import { RecordExportsPage } from "@/features/record-exports/presentation/RecordExportsPage";
import { pageMeta } from "@/features/shared/pageMeta";

type PageProps = { params: { householdId: string } };

export const meta = pageMeta({ title: "記録の出力" });

export default function Page({ params }: PageProps) {
  const { householdId } = params;
  return <RecordExportsPage householdId={householdId} />;
}
