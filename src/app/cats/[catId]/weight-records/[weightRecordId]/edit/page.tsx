import type { Metadata } from "next";
import { EditWeightRecordPage } from "@/features/weight-records/presentation/EditWeightRecordPage";

export const metadata: Metadata = { title: "体重記録を編集する" };

type PageProps = {
  params: Promise<{ catId: string; weightRecordId: string }>;
};

export default async function Page({ params }: PageProps) {
  const { catId, weightRecordId } = await params;
  return (
    <EditWeightRecordPage
      key={weightRecordId}
      catId={catId}
      weightRecordId={weightRecordId}
    />
  );
}
