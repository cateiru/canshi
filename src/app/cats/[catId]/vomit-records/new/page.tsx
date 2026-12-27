import { pageMeta } from "@/features/shared/pageMeta";
import { NewVomitRecordPage } from "@/features/vomit-records/presentation/NewVomitRecordPage";

export const meta = pageMeta({ title: "嘔吐を記録する" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  return <NewVomitRecordPage key={catId} catId={catId} />;
}
