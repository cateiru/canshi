import { parseCursorPage } from "@/presentation/graphql/client/cursorPage";
import { useSearchParamsRecord } from "@/presentation/navigation/router";
import { pageMeta } from "@/presentation/shared/pageMeta";
import { WaterRecordsPage } from "@/presentation/water-records/WaterRecordsPage";

export const meta = pageMeta({ title: "水の記録" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  const page = parseCursorPage(useSearchParamsRecord());
  return <WaterRecordsPage key={catId} catId={catId} page={page} />;
}
