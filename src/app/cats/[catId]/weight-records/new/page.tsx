import type { Metadata } from "next";
import { NewWeightRecordPage } from "@/features/weight-records/presentation/NewWeightRecordPage";

export const metadata: Metadata = { title: "体重を記録する" };

type PageProps = {
  params: Promise<{ catId: string }>;
};

export default async function Page({ params }: PageProps) {
  const { catId } = await params;
  return <NewWeightRecordPage key={catId} catId={catId} />;
}
