import { parseCursorPage } from "@/features/graphql/presentation/client/cursorPage";
import { useSearchParamsRecord } from "@/features/navigation/router";
import { pageMeta } from "@/features/shared/pageMeta";
import { WeightRecordsPage } from "@/features/weight-records/presentation/WeightRecordsPage";

export const meta = pageMeta({ title: "体重記録" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  const page = parseCursorPage(useSearchParamsRecord());
  return <WeightRecordsPage key={catId} catId={catId} page={page} />;
}
