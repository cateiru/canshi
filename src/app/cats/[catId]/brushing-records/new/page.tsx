import { NewBrushingRecordPage } from "@/presentation/brushing-records/NewBrushingRecordPage";
import { pageMeta } from "@/presentation/shared/pageMeta";

export const meta = pageMeta({ title: "ブラッシングを記録する" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  return <NewBrushingRecordPage key={catId} catId={catId} />;
}
