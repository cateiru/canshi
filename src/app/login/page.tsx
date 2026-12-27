import type { Metadata } from "next";
import { sanitizeCallbackUrl } from "@/features/auth/domain/callbackUrl";
import { LoginPage } from "@/features/auth/presentation/LoginPage";

export const metadata: Metadata = {
  title: "ログイン",
};

type LoginRouteProps = {
  searchParams: Promise<{
    callbackUrl?: string | string[];
    error?: string | string[];
  }>;
};

export default async function LoginRoute({ searchParams }: LoginRouteProps) {
  const { callbackUrl, error } = await searchParams;
  return (
    <LoginPage callbackUrl={sanitizeCallbackUrl(callbackUrl)} error={error} />
  );
}
