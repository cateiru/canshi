import { pageMeta } from "@/features/shared/pageMeta";
import { CatDetailPage } from "@/presentation/cats/CatDetailPage";

export const meta = pageMeta({ title: "ねこ" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  return <CatDetailPage key={catId} catId={catId} />;
}
