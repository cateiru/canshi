import type { Metadata } from "next";
import { AccountSettingsPage } from "@/features/auth/presentation/AccountSettingsPage";

export const metadata: Metadata = { title: "アカウント設定" };

export default function Page() {
  return <AccountSettingsPage />;
}
