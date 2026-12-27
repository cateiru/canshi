import type { Metadata } from "next";
import { NewShampooRecordPage } from "@/features/shampoo-records/presentation/NewShampooRecordPage";

export const metadata: Metadata = { title: "シャンプーを記録する" };

type PageProps = {
  params: Promise<{ catId: string }>;
};

export default async function Page({ params }: PageProps) {
  const { catId } = await params;
  return <NewShampooRecordPage key={catId} catId={catId} />;
}
