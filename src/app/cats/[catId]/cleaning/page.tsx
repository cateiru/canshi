import { pageMeta } from "@/features/shared/pageMeta";
import { CleaningPage } from "@/presentation/cleaning/CleaningPage";

export const meta = pageMeta({ title: "掃除記録" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  return <CleaningPage key={catId} catId={catId} />;
}
