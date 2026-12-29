import { pageMeta } from "@/presentation/shared/pageMeta";
import { NewWaterRecordPage } from "@/presentation/water-records/NewWaterRecordPage";

export const meta = pageMeta({ title: "水を記録する" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  return <NewWaterRecordPage key={catId} catId={catId} />;
}
