import { parseCursorPage } from "@/features/graphql/presentation/client/cursorPage";
import { useSearchParamsRecord } from "@/features/navigation/router";
import { PoopRecordsPage } from "@/features/poop-records/presentation/PoopRecordsPage";
import { pageMeta } from "@/features/shared/pageMeta";

export const meta = pageMeta({ title: "うんち記録" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  const page = parseCursorPage(useSearchParamsRecord());
  return <PoopRecordsPage key={catId} catId={catId} page={page} />;
}
