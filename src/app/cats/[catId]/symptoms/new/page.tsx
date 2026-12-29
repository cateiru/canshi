import { pageMeta } from "@/presentation/shared/pageMeta";
import { NewSymptomPage } from "@/presentation/symptoms/NewSymptomPage";

export const meta = pageMeta({ title: "症状を記録する" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  return <NewSymptomPage key={catId} catId={catId} />;
}
