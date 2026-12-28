import { NewPoopRecordPage } from "@/features/poop-records/presentation/NewPoopRecordPage";
import { pageMeta } from "@/features/shared/pageMeta";

export const meta = pageMeta({ title: "うんちを記録する" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  return <NewPoopRecordPage key={catId} catId={catId} />;
}
