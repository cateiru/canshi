import { pageMeta } from "@/features/shared/pageMeta";
import { EditShampooRecordPage } from "@/presentation/shampoo-records/EditShampooRecordPage";

export const meta = pageMeta({ title: "シャンプー記録を編集する" });

type PageProps = {
  params: { catId: string; shampooRecordId: string };
};

export default function Page({ params }: PageProps) {
  const { catId, shampooRecordId } = params;
  return (
    <EditShampooRecordPage
      key={shampooRecordId}
      catId={catId}
      shampooRecordId={shampooRecordId}
    />
  );
}
