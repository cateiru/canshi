import { getCloudflareContext } from "@opennextjs/cloudflare";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { sanitizeCallbackUrl } from "@/features/auth/domain/callbackUrl";
import { isDevelopmentLoginEnabled } from "@/features/auth/infrastructure/developmentLogin";
import { LoginView } from "@/features/auth/presentation/LoginView";
import { getCurrentUser } from "@/features/auth/presentation/session";

export const metadata: Metadata = {
  title: "ログイン",
};

export const dynamic = "force-dynamic";

type LoginPageProps = {
  searchParams: Promise<{
    callbackUrl?: string | string[];
    error?: string | string[];
  }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { callbackUrl: rawCallbackUrl, error } = await searchParams;
  const callbackUrl = sanitizeCallbackUrl(rawCallbackUrl);

  if (await getCurrentUser()) {
    redirect(callbackUrl);
  }

  const { env } = getCloudflareContext();

  return (
    <LoginView
      callbackUrl={callbackUrl}
      error={error}
      developmentLogin={isDevelopmentLoginEnabled(env)}
    />
  );
}
