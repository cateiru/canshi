import { RecordExportsPage } from "@/presentation/record-exports/RecordExportsPage";
import { pageMeta } from "@/presentation/shared/pageMeta";

type PageProps = { params: { householdId: string } };

export const meta = pageMeta({ title: "記録の出力" });

export default function Page({ params }: PageProps) {
  const { householdId } = params;
  return <RecordExportsPage householdId={householdId} />;
}
