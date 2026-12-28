import { pageMeta } from "@/features/shared/pageMeta";
import { EditVomitRecordPage } from "@/features/vomit-records/presentation/EditVomitRecordPage";

export const meta = pageMeta({ title: "嘔吐記録を編集する" });

type PageProps = {
  params: { catId: string; vomitRecordId: string };
};

export default function Page({ params }: PageProps) {
  const { catId, vomitRecordId } = params;
  return (
    <EditVomitRecordPage
      key={vomitRecordId}
      catId={catId}
      vomitRecordId={vomitRecordId}
    />
  );
}
