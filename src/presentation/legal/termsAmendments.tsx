import type { LegalAmendment } from "./document";
import { TERMS_ARTICLES } from "./terms";

/**
 * 利用規約の改定（新しい順）。次に改定するときの手順は README.md を参照。
 * 適用を始める日は、前もってお知らせするため、その日より前に本番へ出し、更新情報
 * （`release-notes.json`）に書いた日とそろえる
 */
export const TERMS_AMENDMENTS: [LegalAmendment, ...LegalAmendment[]] = [
  {
    // #941 のアカウントの削除。公開は適用を始めた後（#1053）
    effectiveOn: "2027-01-07",
    summary: [
      "退会（アカウントの削除）を、お問い合わせで申し出るのではなく、アカウント設定からできるようにします（適用を始めた後に追加します）。",
      "退会する前に、家を削除したり、家から抜けたりする必要をなくします。退会したときに、入っている家がどうなるかを書き加えます。",
    ],
    sections: TERMS_ARTICLES,
  },
];
