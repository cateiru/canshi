import { pageMeta } from "@/features/shared/pageMeta";
import { EditCatPage } from "@/presentation/cats/EditCatPage";

export const meta = pageMeta({ title: "ねこを編集する" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  return <EditCatPage key={catId} catId={catId} />;
}
