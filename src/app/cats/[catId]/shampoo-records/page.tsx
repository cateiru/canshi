import { useSearchParamsRecord } from "@/features/navigation/router";
import { pageMeta } from "@/features/shared/pageMeta";
import { parseCursorPage } from "@/presentation/graphql/client/cursorPage";
import { ShampooRecordsPage } from "@/presentation/shampoo-records/ShampooRecordsPage";

export const meta = pageMeta({ title: "シャンプー記録" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  const page = parseCursorPage(useSearchParamsRecord());
  return <ShampooRecordsPage key={catId} catId={catId} page={page} />;
}
