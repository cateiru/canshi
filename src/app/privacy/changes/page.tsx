import { PrivacyIcon } from "@canshi/shared/ui/RecordIcons";
import type { Metadata } from "next";
import {
  sanitizeCallbackUrl,
  withCallbackUrl,
} from "@/features/auth/domain/callbackUrl";
import { PRIVACY_PATH } from "@/features/legal/constants";
import { guestLoginHref } from "@/features/legal/guestLoginHref";
import { LegalChangesView } from "@/features/legal/LegalChangesView";
import { PRIVACY_AMENDMENT, PRIVACY_SECTIONS } from "@/features/legal/privacy";

export const metadata: Metadata = {
  title: "プライバシーポリシーの差分",
  // 改定前の文が今のポリシーとして検索結果に出ないよう、検索の対象にしない（sitemap.xml にも載せない）
  robots: { index: false },
};

type PrivacyChangesPageProps = {
  searchParams: Promise<{ callbackUrl?: string | string[] }>;
};

/**
 * プライバシーポリシーの、最後の改定の差分。プライバシーポリシーと同じく、ログインしていなくても見られ、
 * ログイン後の遷移先（`callbackUrl`）を引き継ぐ
 */
export default async function PrivacyChangesPage({
  searchParams,
}: PrivacyChangesPageProps) {
  const { callbackUrl } = await searchParams;

  return (
    <LegalChangesView
      documentTitle="プライバシーポリシー"
      documentHref={withCallbackUrl(
        PRIVACY_PATH,
        sanitizeCallbackUrl(callbackUrl),
      )}
      icon={PrivacyIcon}
      sections={PRIVACY_SECTIONS}
      numbering="section"
      amendment={PRIVACY_AMENDMENT}
      loginHref={await guestLoginHref(callbackUrl)}
    />
  );
}
