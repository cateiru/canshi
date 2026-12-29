import { EditExpensePage } from "@/presentation/expenses/EditExpensePage";
import { pageMeta } from "@/presentation/shared/pageMeta";

export const meta = pageMeta({ title: "支出記録を編集する" });

type PageProps = {
  params: { catId: string; expenseId: string };
};

export default function Page({ params }: PageProps) {
  const { catId, expenseId } = params;
  return (
    <EditExpensePage key={expenseId} catId={catId} expenseId={expenseId} />
  );
}
