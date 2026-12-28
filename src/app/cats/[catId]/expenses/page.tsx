import { ExpensesPage } from "@/features/expenses/presentation/ExpensesPage";
import { parseCursorPage } from "@/features/graphql/presentation/client/cursorPage";
import { useSearchParamsRecord } from "@/features/navigation/router";
import { pageMeta } from "@/features/shared/pageMeta";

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
