import { EditPoopRecordPage } from "@/features/poop-records/presentation/EditPoopRecordPage";
import { pageMeta } from "@/features/shared/pageMeta";

export const meta = pageMeta({ title: "うんち記録を編集する" });

type PageProps = {
  params: { catId: string; poopRecordId: string };
};

export default function Page({ params }: PageProps) {
  const { catId, poopRecordId } = params;
  return (
    <EditPoopRecordPage
      key={poopRecordId}
      catId={catId}
      poopRecordId={poopRecordId}
    />
  );
}
