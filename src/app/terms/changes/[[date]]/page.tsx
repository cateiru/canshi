import { TermsIcon } from "@canshi/shared/ui/RecordIcons";
import {
  sanitizeCallbackUrl,
  withCallbackUrl,
} from "@/domain/auth/callbackUrl";
import { TERMS_CHANGES_PATH, TERMS_PATH } from "@/presentation/legal/constants";
import { LegalChangesView } from "@/presentation/legal/LegalChangesView";
import { TERMS_AMENDMENTS } from "@/presentation/legal/termsAmendments";
import {
  notFound,
  useSearchParamsRecord,
} from "@/presentation/navigation/router";
import { pageMeta } from "@/presentation/shared/pageMeta";

export const meta = pageMeta({
  title: "利用規約の差分",
  // 改定前の文が今の規約として検索結果に出ないよう、検索の対象にしない（sitemap.xml にも載せない）
  noindex: true,
});

type TermsChangesPageProps = {
  params: { date?: string };
};

/**
 * 利用規約の、改定前と改定後の差分。`/terms/changes` は最後の改定を、その下に適用を始める日を
 * 付けた URL（`/terms/changes/2027-01-07`）はその改定を表示する。利用規約と同じく、
 * ログインしていなくても見られ、ログイン後の遷移先（`callbackUrl`）を引き継ぐ
 */
export default function TermsChangesPage({ params }: TermsChangesPageProps) {
  const { date } = params;
  const { callbackUrl: callbackUrlParam } = useSearchParamsRecord();
  const amendment = date
    ? TERMS_AMENDMENTS.find(({ effectiveOn }) => effectiveOn === date)
    : TERMS_AMENDMENTS[0];
  if (!amendment) {
    notFound();
  }
  const callbackUrl = sanitizeCallbackUrl(callbackUrlParam);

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
      callbackUrl={callbackUrl}
    />
  );
}
