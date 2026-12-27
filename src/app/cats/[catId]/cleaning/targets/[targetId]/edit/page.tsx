import type { Metadata } from "next";
import { EditCleaningTargetPage } from "@/features/cleaning/presentation/EditCleaningTargetPage";

export const metadata: Metadata = { title: "掃除対象を編集する" };

type PageProps = {
  params: Promise<{ catId: string; targetId: string }>;
};

export default async function Page({ params }: PageProps) {
  const { catId, targetId } = await params;
  return (
    <EditCleaningTargetPage key={targetId} catId={catId} targetId={targetId} />
  );
}
