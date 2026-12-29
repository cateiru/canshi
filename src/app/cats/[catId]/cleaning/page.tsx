import { CleaningPage } from "@/presentation/cleaning/CleaningPage";
import { pageMeta } from "@/presentation/shared/pageMeta";

export const meta = pageMeta({ title: "掃除記録" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  return <CleaningPage key={catId} catId={catId} />;
}
