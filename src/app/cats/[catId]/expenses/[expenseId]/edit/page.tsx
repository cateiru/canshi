import { EditExpensePage } from "@/features/expenses/presentation/EditExpensePage";
import { pageMeta } from "@/features/shared/pageMeta";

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
