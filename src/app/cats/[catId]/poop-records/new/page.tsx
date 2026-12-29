import { pageMeta } from "@/features/shared/pageMeta";
import { NewPoopRecordPage } from "@/presentation/poop-records/NewPoopRecordPage";

export const meta = pageMeta({ title: "うんちを記録する" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  return <NewPoopRecordPage key={catId} catId={catId} />;
}
