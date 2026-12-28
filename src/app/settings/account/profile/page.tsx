import { pageMeta } from "@/features/shared/pageMeta";
import { EditProfilePage } from "@/features/users/presentation/EditProfilePage";

export const meta = pageMeta({ title: "プロフィールを編集する" });

export default function Page() {
  return <EditProfilePage />;
}
