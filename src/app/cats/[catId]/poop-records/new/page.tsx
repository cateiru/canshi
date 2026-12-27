import type { Metadata } from "next";
import { NewPoopRecordPage } from "@/features/poop-records/presentation/NewPoopRecordPage";

export const metadata: Metadata = { title: "うんちを記録する" };

type PageProps = {
  params: Promise<{ catId: string }>;
};

export default async function Page({ params }: PageProps) {
  const { catId } = await params;
  return <NewPoopRecordPage key={catId} catId={catId} />;
}
