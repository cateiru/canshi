import type { Metadata } from "next";
import { NewBrushingRecordPage } from "@/features/brushing-records/presentation/NewBrushingRecordPage";

export const metadata: Metadata = { title: "ブラッシングを記録する" };

type PageProps = {
  params: Promise<{ catId: string }>;
};

export default async function Page({ params }: PageProps) {
  const { catId } = await params;
  return <NewBrushingRecordPage key={catId} catId={catId} />;
}
