import { parseCursorPage } from "@/features/graphql/presentation/client/cursorPage";
import { useSearchParamsRecord } from "@/features/navigation/router";
import { pageMeta } from "@/features/shared/pageMeta";
import { WaterRecordsPage } from "@/features/water-records/presentation/WaterRecordsPage";

export const meta = pageMeta({ title: "水の記録" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  const page = parseCursorPage(useSearchParamsRecord());
  return <WaterRecordsPage key={catId} catId={catId} page={page} />;
}
