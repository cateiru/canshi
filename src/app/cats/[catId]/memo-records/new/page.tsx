import type { Metadata } from "next";
import { NewMemoRecordPage } from "@/features/memo-records/presentation/NewMemoRecordPage";

export const metadata: Metadata = { title: "メモを記録する" };

type PageProps = {
  params: Promise<{ catId: string }>;
};

export default async function Page({ params }: PageProps) {
  const { catId } = await params;
  return <NewMemoRecordPage key={catId} catId={catId} />;
}
