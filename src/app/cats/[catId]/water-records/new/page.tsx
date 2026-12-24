import type { Metadata } from "next";
import { NewWaterRecordPage } from "@/features/water-records/presentation/NewWaterRecordPage";

export const metadata: Metadata = { title: "水を記録する" };

type PageProps = {
  params: Promise<{ catId: string }>;
};

export default async function Page({ params }: PageProps) {
  const { catId } = await params;
  return <NewWaterRecordPage key={catId} catId={catId} />;
}
