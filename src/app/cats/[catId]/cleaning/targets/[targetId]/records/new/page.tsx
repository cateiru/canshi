import type { Metadata } from "next";
import { NewCleaningRecordPage } from "@/features/cleaning/presentation/NewCleaningRecordPage";

export const metadata: Metadata = { title: "掃除を記録する" };

type PageProps = {
  params: Promise<{ catId: string; targetId: string }>;
};

export default async function Page({ params }: PageProps) {
  const { catId, targetId } = await params;
  return (
    <NewCleaningRecordPage key={targetId} catId={catId} targetId={targetId} />
  );
}
