import { EditFeedingRecordPage } from "@/presentation/feeding-records/EditFeedingRecordPage";
import { pageMeta } from "@/presentation/shared/pageMeta";

export const meta = pageMeta({ title: "ごはん記録を編集する" });

type PageProps = {
  params: { catId: string; feedingRecordId: string };
};

export default function Page({ params }: PageProps) {
  const { catId, feedingRecordId } = params;
  return (
    <EditFeedingRecordPage
      key={feedingRecordId}
      catId={catId}
      feedingRecordId={feedingRecordId}
    />
  );
}
