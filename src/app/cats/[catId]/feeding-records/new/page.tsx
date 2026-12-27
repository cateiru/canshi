import type { Metadata } from "next";
import { NewFeedingRecordPage } from "@/features/feeding-records/presentation/NewFeedingRecordPage";

export const metadata: Metadata = { title: "ごはんを記録する" };

type PageProps = {
  params: Promise<{ catId: string }>;
};

export default async function Page({ params }: PageProps) {
  const { catId } = await params;
  return <NewFeedingRecordPage key={catId} catId={catId} />;
}
