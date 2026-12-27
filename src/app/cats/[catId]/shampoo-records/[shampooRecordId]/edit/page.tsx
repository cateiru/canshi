import type { Metadata } from "next";
import { EditShampooRecordPage } from "@/features/shampoo-records/presentation/EditShampooRecordPage";

export const metadata: Metadata = { title: "シャンプー記録を編集する" };

type PageProps = {
  params: Promise<{ catId: string; shampooRecordId: string }>;
};

export default async function Page({ params }: PageProps) {
  const { catId, shampooRecordId } = await params;
  return (
    <EditShampooRecordPage
      key={shampooRecordId}
      catId={catId}
      shampooRecordId={shampooRecordId}
    />
  );
}
