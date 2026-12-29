import { PrivacyIcon } from "@canshi/shared/ui/RecordIcons";
import { sanitizeCallbackUrl } from "@/domain/auth/callbackUrl";
import {
  PRIVACY_CHANGES_PATH,
  PRIVACY_ENACTED_ON,
} from "@/presentation/legal/constants";
import { LegalDocumentView } from "@/presentation/legal/LegalDocumentView";
import {
  PRIVACY_PREAMBLE,
  PRIVACY_SECTIONS,
} from "@/presentation/legal/privacy";
import { PRIVACY_AMENDMENTS } from "@/presentation/legal/privacyAmendments";
import { useSearchParamsRecord } from "@/presentation/navigation/router";
import { pageMeta } from "@/presentation/shared/pageMeta";

export const meta = pageMeta({
  title: "プライバシーポリシー",
  // `?callbackUrl=` 付きでも同じ内容のため、クエリを除いた URL を canonical にする
  canonical: true,
});

/**
 * プライバシーポリシー。新規登録の前にも読めるよう、ログインしていなくても見られる
 * （`src/domain/auth/publicPaths.ts`）。ログイン画面から開いたときは、
 * ログイン後の遷移先（`callbackUrl`）を引き継いでログイン画面へ戻れるようにする
 */
export default function PrivacyPage() {
  const { callbackUrl } = useSearchParamsRecord();

  return (
    <LegalDocumentView
      title="プライバシーポリシー"
      icon={PrivacyIcon}
      preamble={PRIVACY_PREAMBLE}
      sections={PRIVACY_SECTIONS}
      numbering="section"
      enactedOn={PRIVACY_ENACTED_ON}
      latestAmendment={{
        amendment: PRIVACY_AMENDMENTS[0],
        changesPath: PRIVACY_CHANGES_PATH,
      }}
      callbackUrl={sanitizeCallbackUrl(callbackUrl)}
    />
  );
}
