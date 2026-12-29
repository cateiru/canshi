import { parseCursorPage } from "@/presentation/graphql/client/cursorPage";
import { useSearchParamsRecord } from "@/presentation/navigation/router";
import { pageMeta } from "@/presentation/shared/pageMeta";
import { SymptomsPage } from "@/presentation/symptoms/SymptomsPage";

export const meta = pageMeta({ title: "症状記録" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  const page = parseCursorPage(useSearchParamsRecord());
  return <SymptomsPage key={catId} catId={catId} page={page} />;
}
