import { EditMemoRecordPage } from "@/features/memo-records/presentation/EditMemoRecordPage";
import { pageMeta } from "@/features/shared/pageMeta";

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
