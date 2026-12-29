import { EditShampooRecordPage } from "@/presentation/shampoo-records/EditShampooRecordPage";
import { pageMeta } from "@/presentation/shared/pageMeta";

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
