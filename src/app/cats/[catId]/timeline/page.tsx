import { parseCursorPage } from "@/presentation/graphql/client/cursorPage";
import { useSearchParamsRecord } from "@/presentation/navigation/router";
import { pageMeta } from "@/presentation/shared/pageMeta";
import { TimelinePage } from "@/presentation/timeline/TimelinePage";

export const meta = pageMeta({ title: "タイムライン" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  const { ym, date, ...position } = useSearchParamsRecord();
  return (
    <TimelinePage
      key={catId}
      catId={catId}
      ym={ym}
      date={date}
      page={parseCursorPage(position)}
    />
  );
}
