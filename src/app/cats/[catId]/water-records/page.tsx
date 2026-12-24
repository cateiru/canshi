import type { Metadata } from "next";
import { parsePageParam } from "@/features/shared/pagination";
import { WaterRecordsPage } from "@/features/water-records/presentation/WaterRecordsPage";

export const metadata: Metadata = { title: "水の記録" };

type PageProps = {
  params: Promise<{ catId: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
};

export default async function Page({ params, searchParams }: PageProps) {
  const { catId } = await params;
  const { page } = await searchParams;
  return (
    <WaterRecordsPage key={catId} catId={catId} page={parsePageParam(page)} />
  );
}
