import type { Metadata } from "next";
import { ApiTokensPage } from "@/features/api/presentation/ApiTokensPage";

export const metadata: Metadata = { title: "APIトークン" };

export default function Page() {
  return <ApiTokensPage />;
}
