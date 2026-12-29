import { EditCatPage } from "@/presentation/cats/EditCatPage";
import { pageMeta } from "@/presentation/shared/pageMeta";

export const meta = pageMeta({ title: "ねこを編集する" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  return <EditCatPage key={catId} catId={catId} />;
}
