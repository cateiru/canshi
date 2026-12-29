import { parseCursorPage } from "@/presentation/graphql/client/cursorPage";
import { MemoRecordsPage } from "@/presentation/memo-records/MemoRecordsPage";
import { useSearchParamsRecord } from "@/presentation/navigation/router";
import { pageMeta } from "@/presentation/shared/pageMeta";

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
