import type { Metadata } from "next";
import { EditExpensePage } from "@/features/expenses/presentation/EditExpensePage";

export const metadata: Metadata = { title: "支出記録を編集する" };

type PageProps = {
  params: Promise<{ catId: string; expenseId: string }>;
};

export default async function Page({ params }: PageProps) {
  const { catId, expenseId } = await params;
  return (
    <EditExpensePage key={expenseId} catId={catId} expenseId={expenseId} />
  );
}
