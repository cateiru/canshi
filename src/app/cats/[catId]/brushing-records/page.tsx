import { useSearchParamsRecord } from "@/features/navigation/router";
import { pageMeta } from "@/features/shared/pageMeta";
import { BrushingRecordsPage } from "@/presentation/brushing-records/BrushingRecordsPage";
import { parseCursorPage } from "@/presentation/graphql/client/cursorPage";

export const meta = pageMeta({ title: "ブラッシング記録" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  const page = parseCursorPage(useSearchParamsRecord());
  return <BrushingRecordsPage key={catId} catId={catId} page={page} />;
}
