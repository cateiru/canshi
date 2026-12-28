import { TermsIcon } from "@canshi/shared/ui/RecordIcons";
import { sanitizeCallbackUrl } from "@/features/auth/domain/callbackUrl";
import {
  TERMS_CHANGES_PATH,
  TERMS_ENACTED_ON,
} from "@/features/legal/constants";
import { LegalDocumentView } from "@/features/legal/LegalDocumentView";
import { TERMS_ARTICLES, TERMS_PREAMBLE } from "@/features/legal/terms";
import { TERMS_AMENDMENTS } from "@/features/legal/termsAmendments";
import { useSearchParamsRecord } from "@/features/navigation/router";
import { pageMeta } from "@/features/shared/pageMeta";

export const meta = pageMeta({
  title: "利用規約",
  // `?callbackUrl=` 付きでも同じ内容のため、クエリを除いた URL を canonical にする
  canonical: true,
});

/**
 * 利用規約。新規登録の前にも読めるよう、ログインしていなくても見られる
 * （`src/features/auth/domain/publicPaths.ts`）。ログイン画面から開いたときは、
 * ログイン後の遷移先（`callbackUrl`）を引き継いでログイン画面へ戻れるようにする
 */
export default function TermsPage() {
  const { callbackUrl } = useSearchParamsRecord();

  return (
    <LegalDocumentView
      title="利用規約"
      icon={TermsIcon}
      preamble={TERMS_PREAMBLE}
      sections={TERMS_ARTICLES}
      numbering="article"
      enactedOn={TERMS_ENACTED_ON}
      latestAmendment={{
        amendment: TERMS_AMENDMENTS[0],
        changesPath: TERMS_CHANGES_PATH,
      }}
      callbackUrl={sanitizeCallbackUrl(callbackUrl)}
    />
  );
}
