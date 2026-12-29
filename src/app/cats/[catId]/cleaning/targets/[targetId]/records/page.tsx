import { CleaningRecordsPage } from "@/presentation/cleaning/CleaningRecordsPage";
import { parseCursorPage } from "@/presentation/graphql/client/cursorPage";
import { useSearchParamsRecord } from "@/presentation/navigation/router";
import { pageMeta } from "@/presentation/shared/pageMeta";

export const meta = pageMeta({ title: "実施記録" });

type PageProps = {
  params: { catId: string; targetId: string };
};

export default function Page({ params }: PageProps) {
  const { catId, targetId } = params;
  const page = parseCursorPage(useSearchParamsRecord());
  return (
    <CleaningRecordsPage
      key={targetId}
      catId={catId}
      targetId={targetId}
      page={page}
    />
  );
}
