import { pageMeta } from "@/features/shared/pageMeta";
import { EditFeedingRecordPage } from "@/presentation/feeding-records/EditFeedingRecordPage";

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
