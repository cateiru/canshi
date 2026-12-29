import { CatDetailPage } from "@/presentation/cats/CatDetailPage";
import { pageMeta } from "@/presentation/shared/pageMeta";

export const meta = pageMeta({ title: "ねこ" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  return <CatDetailPage key={catId} catId={catId} />;
}
