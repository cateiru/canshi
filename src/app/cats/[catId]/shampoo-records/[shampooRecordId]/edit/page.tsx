import { EditShampooRecordPage } from "@/features/shampoo-records/presentation/EditShampooRecordPage";
import { pageMeta } from "@/features/shared/pageMeta";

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
