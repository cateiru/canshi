import type { Metadata } from "next";
import {
  sanitizeCallbackUrl,
  withCallbackUrl,
} from "@/features/auth/domain/callbackUrl";
import { getCurrentUser } from "@/features/auth/presentation/session";
import { TermsOfServiceView } from "@/features/terms/TermsOfServiceView";

export const metadata: Metadata = {
  title: "利用規約",
};

type TermsPageProps = {
  searchParams: Promise<{ callbackUrl?: string | string[] }>;
};

/**
 * 利用規約。新規登録の前にも読めるよう、ログインしていなくても見られる
 * （`src/features/auth/domain/publicPaths.ts`）。ログイン画面から開いたときは、
 * ログイン後の遷移先（`callbackUrl`）を引き継いでログイン画面へ戻れるようにする
 */
export default async function TermsPage({ searchParams }: TermsPageProps) {
  const [user, { callbackUrl }] = await Promise.all([
    getCurrentUser(),
    searchParams,
  ]);

  return (
    <TermsOfServiceView
      loginHref={
        user
          ? undefined
          : withCallbackUrl("/login", sanitizeCallbackUrl(callbackUrl))
      }
    />
  );
}
