import { parseCursorPage } from "@/features/graphql/presentation/client/cursorPage";
import { useSearchParamsRecord } from "@/features/navigation/router";
import { pageMeta } from "@/features/shared/pageMeta";
import { SymptomsPage } from "@/features/symptoms/presentation/SymptomsPage";

export const meta = pageMeta({ title: "症状記録" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  const page = parseCursorPage(useSearchParamsRecord());
  return <SymptomsPage key={catId} catId={catId} page={page} />;
}
