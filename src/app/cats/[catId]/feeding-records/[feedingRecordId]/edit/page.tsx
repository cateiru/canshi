import type { Metadata } from "next";
import { EditFeedingRecordPage } from "@/features/feeding-records/presentation/EditFeedingRecordPage";

export const metadata: Metadata = { title: "ごはん記録を編集する" };

type PageProps = {
  params: Promise<{ catId: string; feedingRecordId: string }>;
};

export default async function Page({ params }: PageProps) {
  const { catId, feedingRecordId } = await params;
  return (
    <EditFeedingRecordPage
      key={feedingRecordId}
      catId={catId}
      feedingRecordId={feedingRecordId}
    />
  );
}
