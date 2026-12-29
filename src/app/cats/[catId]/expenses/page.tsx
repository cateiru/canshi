import { ExpensesPage } from "@/presentation/expenses/ExpensesPage";
import { parseCursorPage } from "@/presentation/graphql/client/cursorPage";
import { useSearchParamsRecord } from "@/presentation/navigation/router";
import { pageMeta } from "@/presentation/shared/pageMeta";

export const meta = pageMeta({ title: "支出記録" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  const { ym, scope, ...position } = useSearchParamsRecord();
  return (
    <ExpensesPage
      key={catId}
      catId={catId}
      ym={ym}
      scope={scope}
      page={parseCursorPage(position)}
    />
  );
}
