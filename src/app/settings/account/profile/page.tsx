import type { Metadata } from "next";
import { EditProfilePage } from "@/features/users/presentation/EditProfilePage";

export const metadata: Metadata = { title: "プロフィールを編集する" };

export default function Page() {
  return <EditProfilePage />;
}
