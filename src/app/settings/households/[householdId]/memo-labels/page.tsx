import { MemoLabelsPage } from "@/features/memo-records/presentation/MemoLabelsPage";
import { pageMeta } from "@/features/shared/pageMeta";

export const meta = pageMeta({ title: "メモのラベル" });

type PageProps = {
  params: { householdId: string };
};

export default function Page({ params }: PageProps) {
  const { householdId } = params;
  return <MemoLabelsPage key={householdId} householdId={householdId} />;
}
