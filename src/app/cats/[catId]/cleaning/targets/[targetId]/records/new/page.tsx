import { pageMeta } from "@/features/shared/pageMeta";
import { NewCleaningRecordPage } from "@/presentation/cleaning/NewCleaningRecordPage";

export const meta = pageMeta({ title: "掃除を記録する" });

type PageProps = {
  params: { catId: string; targetId: string };
};

export default function Page({ params }: PageProps) {
  const { catId, targetId } = params;
  return (
    <NewCleaningRecordPage key={targetId} catId={catId} targetId={targetId} />
  );
}
