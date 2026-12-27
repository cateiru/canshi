import { parseCursorPage } from "@/features/graphql/presentation/client/cursorPage";
import { useSearchParamsRecord } from "@/features/navigation/router";
import { ShampooRecordsPage } from "@/features/shampoo-records/presentation/ShampooRecordsPage";
import { pageMeta } from "@/features/shared/pageMeta";

export const meta = pageMeta({ title: "シャンプー記録" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  const page = parseCursorPage(useSearchParamsRecord());
  return <ShampooRecordsPage key={catId} catId={catId} page={page} />;
}
