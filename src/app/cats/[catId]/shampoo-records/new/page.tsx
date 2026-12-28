import { NewShampooRecordPage } from "@/features/shampoo-records/presentation/NewShampooRecordPage";
import { pageMeta } from "@/features/shared/pageMeta";

export const meta = pageMeta({ title: "シャンプーを記録する" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  return <NewShampooRecordPage key={catId} catId={catId} />;
}
