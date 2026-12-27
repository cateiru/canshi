import type { Metadata } from "next";
import { HouseholdsPage } from "@/features/households/presentation/HouseholdsPage";

export const metadata: Metadata = { title: "家の設定" };

export default function Page() {
  return <HouseholdsPage />;
}
