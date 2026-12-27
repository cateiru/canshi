import { parseCursorPage } from "@/features/graphql/presentation/client/cursorPage";
import { MemoRecordsPage } from "@/features/memo-records/presentation/MemoRecordsPage";
import { useSearchParamsRecord } from "@/features/navigation/router";
import { pageMeta } from "@/features/shared/pageMeta";

export const meta = pageMeta({ title: "メモ" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  const { label, ...position } = useSearchParamsRecord();
  return (
    <MemoRecordsPage
      key={catId}
      catId={catId}
      labelId={typeof label === "string" && label ? label : undefined}
      page={parseCursorPage(position)}
    />
  );
}
