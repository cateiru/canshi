import type { Metadata } from "next";
import { NewCleaningTargetPage } from "@/features/cleaning/presentation/NewCleaningTargetPage";

export const metadata: Metadata = { title: "掃除対象を追加する" };

type PageProps = {
  params: Promise<{ catId: string }>;
};

export default async function Page({ params }: PageProps) {
  const { catId } = await params;
  return <NewCleaningTargetPage key={catId} catId={catId} />;
}
