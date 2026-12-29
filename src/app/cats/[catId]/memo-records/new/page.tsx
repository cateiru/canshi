import { NewMemoRecordPage } from "@/presentation/memo-records/NewMemoRecordPage";
import { pageMeta } from "@/presentation/shared/pageMeta";

export const meta = pageMeta({ title: "メモを記録する" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  return <NewMemoRecordPage key={catId} catId={catId} />;
}
