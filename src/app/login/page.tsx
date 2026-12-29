import { sanitizeCallbackUrl } from "@/domain/auth/callbackUrl";
import { useSearchParamsRecord } from "@/features/navigation/router";
import { pageMeta } from "@/features/shared/pageMeta";
import { LoginPage } from "@/presentation/auth/LoginPage";

export const meta = pageMeta({
  title: "ログイン",
});

export default function LoginRoute() {
  const { callbackUrl, error } = useSearchParamsRecord();
  return (
    <LoginPage callbackUrl={sanitizeCallbackUrl(callbackUrl)} error={error} />
  );
}
