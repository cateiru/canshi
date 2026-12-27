import type { Metadata } from "next";
import { ExpensesPage } from "@/features/expenses/presentation/ExpensesPage";
import { parseCursorPage } from "@/features/graphql/presentation/client/cursorPage";

export const metadata: Metadata = { title: "支出記録" };

type PageProps = {
  params: Promise<{ catId: string }>;
  searchParams: Promise<{
    ym?: string;
    scope?: string;
    after?: string | string[];
    before?: string | string[];
  }>;
};

export default async function Page({ params, searchParams }: PageProps) {
  const { catId } = await params;
  const { ym, scope, ...position } = await searchParams;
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
