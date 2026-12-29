import { EditCleaningRecordPage } from "@/presentation/cleaning/EditCleaningRecordPage";
import { pageMeta } from "@/presentation/shared/pageMeta";

export const meta = pageMeta({ title: "掃除の記録を編集する" });

type PageProps = {
  params: { catId: string; targetId: string; recordId: string };
};

export default function Page({ params }: PageProps) {
  const { catId, targetId, recordId } = params;
  return (
    <EditCleaningRecordPage
      key={recordId}
      catId={catId}
      targetId={targetId}
      recordId={recordId}
    />
  );
}
