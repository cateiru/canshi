import { parseCursorPage } from "@/features/graphql/presentation/client/cursorPage";
import { useSearchParamsRecord } from "@/features/navigation/router";
import { pageMeta } from "@/features/shared/pageMeta";
import { TimelinePage } from "@/features/timeline/presentation/TimelinePage";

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
