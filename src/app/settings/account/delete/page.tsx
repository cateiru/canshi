import { DeleteAccountPage } from "@/features/account-deletion/presentation/DeleteAccountPage";
import { pageMeta } from "@/features/shared/pageMeta";

export const meta = pageMeta({ title: "アカウントを削除" });

export default function Page() {
  return <DeleteAccountPage />;
}
