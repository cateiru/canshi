import { NewMemoRecordPage } from "@/features/memo-records/presentation/NewMemoRecordPage";
import { pageMeta } from "@/features/shared/pageMeta";

export const meta = pageMeta({ title: "メモを記録する" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  return <NewMemoRecordPage key={catId} catId={catId} />;
}
