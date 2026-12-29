import { pageMeta } from "@/presentation/shared/pageMeta";
import { NewVomitRecordPage } from "@/presentation/vomit-records/NewVomitRecordPage";

export const meta = pageMeta({ title: "嘔吐を記録する" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  return <NewVomitRecordPage key={catId} catId={catId} />;
}
