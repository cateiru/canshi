import { FeedingRecordsPage } from "@/features/feeding-records/presentation/FeedingRecordsPage";
import { parseCursorPage } from "@/features/graphql/presentation/client/cursorPage";
import { useSearchParamsRecord } from "@/features/navigation/router";
import { pageMeta } from "@/features/shared/pageMeta";

export const meta = pageMeta({ title: "ごはん記録" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  const page = parseCursorPage(useSearchParamsRecord());
  return <FeedingRecordsPage key={catId} catId={catId} page={page} />;
}
