import type { Metadata } from "next";
import { NewVomitRecordPage } from "@/features/vomit-records/presentation/NewVomitRecordPage";

export const metadata: Metadata = { title: "嘔吐を記録する" };

type PageProps = {
  params: Promise<{ catId: string }>;
};

export default async function Page({ params }: PageProps) {
  const { catId } = await params;
  return <NewVomitRecordPage key={catId} catId={catId} />;
}
