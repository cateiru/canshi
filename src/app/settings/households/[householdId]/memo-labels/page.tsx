import { MemoLabelsPage } from "@/presentation/memo-records/MemoLabelsPage";
import { pageMeta } from "@/presentation/shared/pageMeta";

export const meta = pageMeta({ title: "メモのラベル" });

type PageProps = {
  params: { householdId: string };
};

export default function Page({ params }: PageProps) {
  const { householdId } = params;
  return <MemoLabelsPage key={householdId} householdId={householdId} />;
}
