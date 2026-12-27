import { EditCleaningRecordPage } from "@/features/cleaning/presentation/EditCleaningRecordPage";
import { pageMeta } from "@/features/shared/pageMeta";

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
