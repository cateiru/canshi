import { MedicationsPage } from "@/features/medications/presentation/MedicationsPage";
import { pageMeta } from "@/features/shared/pageMeta";

export const meta = pageMeta({ title: "服薬予定" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  return <MedicationsPage key={catId} catId={catId} />;
}
