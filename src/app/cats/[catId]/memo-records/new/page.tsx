import { pageMeta } from "@/features/shared/pageMeta";
import { NewMemoRecordPage } from "@/presentation/memo-records/NewMemoRecordPage";

export const meta = pageMeta({ title: "メモを記録する" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  return <NewMemoRecordPage key={catId} catId={catId} />;
}
