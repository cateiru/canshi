import { NewPoopRecordPage } from "@/presentation/poop-records/NewPoopRecordPage";
import { pageMeta } from "@/presentation/shared/pageMeta";

export const meta = pageMeta({ title: "うんちを記録する" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  return <NewPoopRecordPage key={catId} catId={catId} />;
}
