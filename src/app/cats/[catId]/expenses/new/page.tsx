import type { Metadata } from "next";
import { NewExpensePage } from "@/features/expenses/presentation/NewExpensePage";

export const metadata: Metadata = { title: "支出を記録する" };

type PageProps = {
  params: Promise<{ catId: string }>;
};

export default async function Page({ params }: PageProps) {
  const { catId } = await params;
  return <NewExpensePage key={catId} catId={catId} />;
}
