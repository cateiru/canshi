import { NewShampooRecordPage } from "@/presentation/shampoo-records/NewShampooRecordPage";
import { pageMeta } from "@/presentation/shared/pageMeta";

export const meta = pageMeta({ title: "シャンプーを記録する" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  return <NewShampooRecordPage key={catId} catId={catId} />;
}
