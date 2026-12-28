import { EditCatPage } from "@/features/cats/presentation/EditCatPage";
import { pageMeta } from "@/features/shared/pageMeta";

export const meta = pageMeta({ title: "ねこを編集する" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  return <EditCatPage key={catId} catId={catId} />;
}
