import { pageMeta } from "@/features/shared/pageMeta";
import { NewCleaningTargetPage } from "@/presentation/cleaning/NewCleaningTargetPage";

export const meta = pageMeta({ title: "掃除対象を追加する" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  return <NewCleaningTargetPage key={catId} catId={catId} />;
}
