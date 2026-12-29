import { NewFeedingRecordPage } from "@/presentation/feeding-records/NewFeedingRecordPage";
import { pageMeta } from "@/presentation/shared/pageMeta";

export const meta = pageMeta({ title: "ごはんを記録する" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  return <NewFeedingRecordPage key={catId} catId={catId} />;
}
