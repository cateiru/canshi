import { useSearchParamsRecord } from "@/features/navigation/router";
import { pageMeta } from "@/features/shared/pageMeta";
import { CleaningRecordsPage } from "@/presentation/cleaning/CleaningRecordsPage";
import { parseCursorPage } from "@/presentation/graphql/client/cursorPage";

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
