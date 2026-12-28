import { parseCursorPage } from "@/features/graphql/presentation/client/cursorPage";
import { useSearchParamsRecord } from "@/features/navigation/router";
import { pageMeta } from "@/features/shared/pageMeta";
import { VomitRecordsPage } from "@/features/vomit-records/presentation/VomitRecordsPage";

export const meta = pageMeta({ title: "嘔吐記録" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  const page = parseCursorPage(useSearchParamsRecord());
  return <VomitRecordsPage key={catId} catId={catId} page={page} />;
}
