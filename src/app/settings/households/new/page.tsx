import type { Metadata } from "next";
import { NewHouseholdPage } from "@/features/households/presentation/NewHouseholdPage";

export const metadata: Metadata = { title: "家を作成する" };

type PageProps = {
  // 猫一覧（家がないときの案内）から来たときは、作成後に猫一覧へ戻す
  searchParams: Promise<{ from?: string | string[] }>;
};

export default async function Page({ searchParams }: PageProps) {
  const { from } = await searchParams;
  return (
    <NewHouseholdPage destination={from === "cats" ? "cats" : "settings"} />
  );
}
