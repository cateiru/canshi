import { useSearchParamsRecord } from "@/features/navigation/router";
import { pageMeta } from "@/features/shared/pageMeta";
import { FeedingRecordsPage } from "@/presentation/feeding-records/FeedingRecordsPage";
import { parseCursorPage } from "@/presentation/graphql/client/cursorPage";

export const meta = pageMeta({ title: "ごはん記録" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  const page = parseCursorPage(useSearchParamsRecord());
  return <FeedingRecordsPage key={catId} catId={catId} page={page} />;
}
