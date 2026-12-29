import { pageMeta } from "@/features/shared/pageMeta";
import { EditMemoRecordPage } from "@/presentation/memo-records/EditMemoRecordPage";

export const meta = pageMeta({ title: "メモを編集する" });

type PageProps = {
  params: { catId: string; memoRecordId: string };
};

export default function Page({ params }: PageProps) {
  const { catId, memoRecordId } = params;
  return (
    <EditMemoRecordPage
      key={memoRecordId}
      catId={catId}
      memoRecordId={memoRecordId}
    />
  );
}
