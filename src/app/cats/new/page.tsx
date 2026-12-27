import type { Metadata } from "next";
import { NewCatPage } from "@/features/cats/presentation/NewCatPage";

export const metadata: Metadata = { title: "ねこを登録する" };

type PageProps = {
  // 猫一覧の家のまとまりから来たときに、その家を最初から選んでおく
  searchParams: Promise<{ householdId?: string | string[] }>;
};

export default async function Page({ searchParams }: PageProps) {
  const { householdId } = await searchParams;
  return (
    <NewCatPage
      householdId={typeof householdId === "string" ? householdId : undefined}
    />
  );
}
