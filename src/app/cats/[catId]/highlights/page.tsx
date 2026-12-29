import { HighlightsPage } from "@/presentation/highlights/HighlightsPage";
import { pageMeta } from "@/presentation/shared/pageMeta";

export const meta = pageMeta({ title: "ハイライト" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  return <HighlightsPage key={catId} catId={catId} />;
}
