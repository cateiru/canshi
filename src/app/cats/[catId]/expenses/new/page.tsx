import { NewExpensePage } from "@/features/expenses/presentation/NewExpensePage";
import { pageMeta } from "@/features/shared/pageMeta";

export const meta = pageMeta({ title: "支出を記録する" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  return <NewExpensePage key={catId} catId={catId} />;
}
