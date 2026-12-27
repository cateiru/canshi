import type { Metadata } from "next";
import { CatsPage } from "@/features/cats/presentation/CatsPage";

export const metadata: Metadata = { title: "ねこ一覧" };

export default function Page() {
  return <CatsPage />;
}
