import type { Metadata } from "next";
import { DeleteAccountPage } from "@/features/account-deletion/presentation/DeleteAccountPage";

export const metadata: Metadata = { title: "アカウントを削除" };

export default function Page() {
  return <DeleteAccountPage />;
}
