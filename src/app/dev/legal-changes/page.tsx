import { PrivacyIcon } from "@canshi/shared/ui/RecordIcons";
import { DEFAULT_CALLBACK_URL } from "@/features/auth/domain/callbackUrl";
import { type LegalAmendment, revised } from "@/features/legal/document";
import { LegalChangesView } from "@/features/legal/LegalChangesView";

/** 新しい順。真ん中の改定を表示し、前後の改定へのリンクを両方出す */
const AMENDMENTS: LegalAmendment[] = [
  { effectiveOn: "2027-04-01", summary: [], sections: [] },
  {
    effectiveOn: "2027-01-15",
    summary: ["ログインの方法を変えます。", "古い記録の扱いをやめます。"],
    sections: [
      {
        id: "login",
        title: "ログイン",
        clauses: [
          revised(
            "ログインには、",
            { removed: "電話番号に届く番号" },
            { added: "メールアドレスに届くコード" },
            "を使います。",
          ),
          revised({ added: "コードは、一度だけ使えます。" }),
        ],
      },
      {
        id: "records",
        title: "記録",
        clauses: [
          "変わらない文は、差分に出しません。",
          revised({ removed: "古い記録は、別の場所に保存します。" }),
        ],
      },
    ],
  },
  { effectiveOn: "2026-10-01", summary: [], sections: [] },
];

/**
 * 規約・ポリシーの差分のページを、固定のダミーデータで表示する開発用ページ。本物の改定は増えていくため、
 * 前後の改定へのリンクが両方あるときの見た目は、こちらを VRT（e2e/app/vrt.spec.ts）で撮る。
 * 本番では表示しない（`src/app/dev/layout.tsx`）
 */
export default function LegalChangesDevPage() {
  return (
    <LegalChangesView
      documentTitle="プライバシーポリシー"
      documentHref="/privacy"
      icon={PrivacyIcon}
      numbering="section"
      amendments={AMENDMENTS}
      amendment={AMENDMENTS[1]}
      getHref={() => "/dev/legal-changes"}
      callbackUrl={DEFAULT_CALLBACK_URL}
    />
  );
}
