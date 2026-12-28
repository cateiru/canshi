import { NewFeedingRecordPage } from "@/features/feeding-records/presentation/NewFeedingRecordPage";
import { pageMeta } from "@/features/shared/pageMeta";

export const meta = pageMeta({ title: "ごはんを記録する" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  return <NewFeedingRecordPage key={catId} catId={catId} />;
}
