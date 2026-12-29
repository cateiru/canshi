import { pageMeta } from "@/features/shared/pageMeta";
import { MemoLabelsPage } from "@/presentation/memo-records/MemoLabelsPage";

export const meta = pageMeta({ title: "メモのラベル" });

type PageProps = {
  params: { householdId: string };
};

export default function Page({ params }: PageProps) {
  const { householdId } = params;
  return <MemoLabelsPage key={householdId} householdId={householdId} />;
}
