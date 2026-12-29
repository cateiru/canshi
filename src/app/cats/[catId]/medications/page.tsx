import { MedicationsPage } from "@/presentation/medications/MedicationsPage";
import { pageMeta } from "@/presentation/shared/pageMeta";

export const meta = pageMeta({ title: "服薬予定" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  return <MedicationsPage key={catId} catId={catId} />;
}
