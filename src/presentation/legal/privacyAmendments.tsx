import type { LegalAmendment } from "./document";
import { LpLink, PRIVACY_SECTIONS } from "./privacy";
import { PRIVACY_SECTIONS as PRIVACY_SECTIONS_2026_12_28 } from "./privacy-2026-12-28";

/**
 * プライバシーポリシーの改定（新しい順）。次に改定するときの手順は README.md を参照。
 * 適用を始める日は、前もってお知らせするため、その日より前に本番へ出し、更新情報
 * （`release-notes.json`）に書いた日とそろえる
 */
export const PRIVACY_AMENDMENTS: [LegalAmendment, ...LegalAmendment[]] = [
  {
    // 見た目の設定の保存先の変更（#1121）は、適用を始めた後に公開する
    effectiveOn: "2027-01-07",
    summary: [
      "Cookie の使いみちから、見た目の設定（文字の大きさ・配色など）を消します。見た目の設定は、Cookie ではなく端末のストレージに保存するようにします（適用を始めた後に変えます）。",
    ],
    sections: PRIVACY_SECTIONS,
  },
  {
    // #717 のお知らせのメールと、#832 の紹介ページのアクセス解析
    effectiveOn: "2026-12-28",
    summary: [
      "通知設定でオンにしたユーザーは、通知を、ログインに使うメールアドレスでも受け取れるようにします（適用を始めた後に追加します）。",
      <>
        本サービスの紹介ページ（
        <LpLink />
        ）で、アクセス解析のツール（Cloudflare Web
        Analytics）を使います（適用を始めた後に使い始めます）。ログインして使うアプリでは使いません。
      </>,
      "メールが届かなかったときなどに、Cloudflare がそのメールアドレスを期限なく保存することがある点を書き加えます。",
    ],
    sections: PRIVACY_SECTIONS_2026_12_28,
  },
];
