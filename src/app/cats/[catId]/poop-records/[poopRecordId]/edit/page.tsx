import type { Metadata } from "next";
import { EditPoopRecordPage } from "@/features/poop-records/presentation/EditPoopRecordPage";

export const metadata: Metadata = { title: "うんち記録を編集する" };

type PageProps = {
  params: Promise<{ catId: string; poopRecordId: string }>;
};

export default async function Page({ params }: PageProps) {
  const { catId, poopRecordId } = await params;
  return (
    <EditPoopRecordPage
      key={poopRecordId}
      catId={catId}
      poopRecordId={poopRecordId}
    />
  );
}
