import { CleaningPage } from "@/features/cleaning/presentation/CleaningPage";
import { pageMeta } from "@/features/shared/pageMeta";

export const meta = pageMeta({ title: "掃除記録" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  return <CleaningPage key={catId} catId={catId} />;
}
