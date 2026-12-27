import { PrivacyIcon } from "@canshi/shared/ui/RecordIcons";
import {
  sanitizeCallbackUrl,
  withCallbackUrl,
} from "@/features/auth/domain/callbackUrl";
import { PRIVACY_CHANGES_PATH, PRIVACY_PATH } from "@/features/legal/constants";
import { LegalChangesView } from "@/features/legal/LegalChangesView";
import { PRIVACY_AMENDMENTS } from "@/features/legal/privacyAmendments";
import { notFound, useSearchParamsRecord } from "@/features/navigation/router";
import { pageMeta } from "@/features/shared/pageMeta";

export const meta = pageMeta({
  title: "プライバシーポリシーの差分",
  // 改定前の文が今のポリシーとして検索結果に出ないよう、検索の対象にしない（sitemap.xml にも載せない）
  noindex: true,
});

type PrivacyChangesPageProps = {
  params: { date?: string };
};

/**
 * プライバシーポリシーの、改定前と改定後の差分。`/privacy/changes` は最後の改定を、その下に適用を始める日を
 * 付けた URL（`/privacy/changes/2026-12-28`）はその改定を表示する。プライバシーポリシーと同じく、
 * ログインしていなくても見られ、ログイン後の遷移先（`callbackUrl`）を引き継ぐ
 */
export default function PrivacyChangesPage({
  params,
}: PrivacyChangesPageProps) {
  const { date } = params;
  const { callbackUrl: callbackUrlParam } = useSearchParamsRecord();
  const amendment = date
    ? PRIVACY_AMENDMENTS.find(({ effectiveOn }) => effectiveOn === date)
    : PRIVACY_AMENDMENTS[0];
  if (!amendment) {
    notFound();
  }
  const callbackUrl = sanitizeCallbackUrl(callbackUrlParam);

  return (
    <LegalChangesView
      documentTitle="プライバシーポリシー"
      documentHref={withCallbackUrl(PRIVACY_PATH, callbackUrl)}
      icon={PrivacyIcon}
      numbering="section"
      amendments={PRIVACY_AMENDMENTS}
      amendment={amendment}
      getHref={({ effectiveOn }) =>
        withCallbackUrl(`${PRIVACY_CHANGES_PATH}/${effectiveOn}`, callbackUrl)
      }
      callbackUrl={callbackUrl}
    />
  );
}
