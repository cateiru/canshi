import { pageMeta } from "@/features/shared/pageMeta";
import { DeleteAccountPage } from "@/presentation/account-deletion/DeleteAccountPage";

export const meta = pageMeta({ title: "アカウントを削除" });

export default function Page() {
  return <DeleteAccountPage />;
}
