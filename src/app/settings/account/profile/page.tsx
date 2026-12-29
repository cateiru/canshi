import { pageMeta } from "@/presentation/shared/pageMeta";
import { EditProfilePage } from "@/presentation/users/EditProfilePage";

export const meta = pageMeta({ title: "プロフィールを編集する" });

export default function Page() {
  return <EditProfilePage />;
}
