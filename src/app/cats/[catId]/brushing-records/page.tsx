import { BrushingRecordsPage } from "@/features/brushing-records/presentation/BrushingRecordsPage";
import { parseCursorPage } from "@/features/graphql/presentation/client/cursorPage";
import { useSearchParamsRecord } from "@/features/navigation/router";
import { pageMeta } from "@/features/shared/pageMeta";

export const meta = pageMeta({ title: "ブラッシング記録" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  const page = parseCursorPage(useSearchParamsRecord());
  return <BrushingRecordsPage key={catId} catId={catId} page={page} />;
}
