import { useSearchParamsRecord } from "@/features/navigation/router";
import { pageMeta } from "@/features/shared/pageMeta";
import { parseCursorPage } from "@/presentation/graphql/client/cursorPage";
import { PoopRecordsPage } from "@/presentation/poop-records/PoopRecordsPage";

export const meta = pageMeta({ title: "うんち記録" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  const page = parseCursorPage(useSearchParamsRecord());
  return <PoopRecordsPage key={catId} catId={catId} page={page} />;
}
