import { PrivacyIcon } from "@canshi/shared/ui/RecordIcons";
import type { Metadata } from "next";
import { sanitizeCallbackUrl } from "@/features/auth/domain/callbackUrl";
import {
  PRIVACY_CHANGES_PATH,
  PRIVACY_ENACTED_ON,
} from "@/features/legal/constants";
import { LegalDocumentView } from "@/features/legal/LegalDocumentView";
import { PRIVACY_PREAMBLE, PRIVACY_SECTIONS } from "@/features/legal/privacy";
import { PRIVACY_AMENDMENTS } from "@/features/legal/privacyAmendments";
import { SELF_CANONICAL_ALTERNATES } from "@/features/shared/selfCanonical";

export const metadata: Metadata = {
  title: "プライバシーポリシー",
  // `?callbackUrl=` 付きでも同じ内容のため、クエリを除いた URL を canonical にする
  alternates: SELF_CANONICAL_ALTERNATES,
};

type PrivacyPageProps = {
  searchParams: Promise<{ callbackUrl?: string | string[] }>;
};

/**
 * プライバシーポリシー。新規登録の前にも読めるよう、ログインしていなくても見られる
 * （`src/features/auth/domain/publicPaths.ts`）。ログイン画面から開いたときは、
 * ログイン後の遷移先（`callbackUrl`）を引き継いでログイン画面へ戻れるようにする
 */
export default async function PrivacyPage({ searchParams }: PrivacyPageProps) {
  const { callbackUrl } = await searchParams;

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
