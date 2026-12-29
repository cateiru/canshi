import { EditCleaningTargetPage } from "@/presentation/cleaning/EditCleaningTargetPage";
import { pageMeta } from "@/presentation/shared/pageMeta";

export const meta = pageMeta({ title: "掃除対象を編集する" });

type PageProps = {
  params: { catId: string; targetId: string };
};

export default function Page({ params }: PageProps) {
  const { catId, targetId } = params;
  return (
    <EditCleaningTargetPage key={targetId} catId={catId} targetId={targetId} />
  );
}
