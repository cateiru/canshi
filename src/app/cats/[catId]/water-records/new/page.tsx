import { pageMeta } from "@/features/shared/pageMeta";
import { NewWaterRecordPage } from "@/features/water-records/presentation/NewWaterRecordPage";

export const meta = pageMeta({ title: "水を記録する" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  return <NewWaterRecordPage key={catId} catId={catId} />;
}
