import { CatDetailPage } from "@/features/cats/presentation/CatDetailPage";
import { pageMeta } from "@/features/shared/pageMeta";

export const meta = pageMeta({ title: "ねこ" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  return <CatDetailPage key={catId} catId={catId} />;
}
