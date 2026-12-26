import { TermsIcon } from "@canshi/shared/ui/RecordIcons";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  sanitizeCallbackUrl,
  withCallbackUrl,
} from "@/features/auth/domain/callbackUrl";
import { TERMS_CHANGES_PATH, TERMS_PATH } from "@/features/legal/constants";
import { guestLoginHref } from "@/features/legal/guestLoginHref";
import { LegalChangesView } from "@/features/legal/LegalChangesView";
import { TERMS_AMENDMENTS } from "@/features/legal/termsAmendments";

export const metadata: Metadata = {
  title: "利用規約の差分",
  // 改定前の文が今の規約として検索結果に出ないよう、検索の対象にしない（sitemap.xml にも載せない）
  robots: { index: false },
};

type TermsChangesPageProps = {
  params: Promise<{ date?: string[] }>;
  searchParams: Promise<{ callbackUrl?: string | string[] }>;
};

/**
 * 利用規約の、改定前と改定後の差分。`/terms/changes` は最後の改定を、その下に適用を始める日を
 * 付けた URL（`/terms/changes/2027-01-07`）はその改定を表示する。利用規約と同じく、
 * ログインしていなくても見られ、ログイン後の遷移先（`callbackUrl`）を引き継ぐ
 */
export default async function TermsChangesPage({
  params,
  searchParams,
}: TermsChangesPageProps) {
  const [{ date }, query] = await Promise.all([params, searchParams]);
  const amendment = date
    ? TERMS_AMENDMENTS.find(({ effectiveOn }) => effectiveOn === date.join("/"))
    : TERMS_AMENDMENTS[0];
  if (!amendment) {
    notFound();
  }
  const callbackUrl = sanitizeCallbackUrl(query.callbackUrl);

  return (
    <LegalChangesView
      documentTitle="利用規約"
      documentHref={withCallbackUrl(TERMS_PATH, callbackUrl)}
      icon={TermsIcon}
      numbering="article"
      amendments={TERMS_AMENDMENTS}
      amendment={amendment}
      getHref={({ effectiveOn }) =>
        withCallbackUrl(`${TERMS_CHANGES_PATH}/${effectiveOn}`, callbackUrl)
      }
      loginHref={await guestLoginHref(callbackUrl)}
    />
  );
}
