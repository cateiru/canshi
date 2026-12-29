import { parseCursorPage } from "@/presentation/graphql/client/cursorPage";
import { useSearchParamsRecord } from "@/presentation/navigation/router";
import { ShampooRecordsPage } from "@/presentation/shampoo-records/ShampooRecordsPage";
import { pageMeta } from "@/presentation/shared/pageMeta";

export const meta = pageMeta({ title: "シャンプー記録" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  const page = parseCursorPage(useSearchParamsRecord());
  return <ShampooRecordsPage key={catId} catId={catId} page={page} />;
}
