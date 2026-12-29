import { useSearchParamsRecord } from "@/features/navigation/router";
import { pageMeta } from "@/features/shared/pageMeta";
import { parseCursorPage } from "@/presentation/graphql/client/cursorPage";
import { WeightRecordsPage } from "@/presentation/weight-records/WeightRecordsPage";

export const meta = pageMeta({ title: "体重記録" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  const page = parseCursorPage(useSearchParamsRecord());
  return <WeightRecordsPage key={catId} catId={catId} page={page} />;
}
