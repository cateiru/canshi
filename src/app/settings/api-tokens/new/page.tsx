import type { Metadata } from "next";
import { NewApiTokenPage } from "@/features/api/presentation/NewApiTokenPage";

export const metadata: Metadata = { title: "APIトークンを発行する" };

export default function Page() {
  return <NewApiTokenPage />;
}
