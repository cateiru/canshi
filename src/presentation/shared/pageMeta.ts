import type { MetaDescriptor, MetaFunction } from "react-router";
import { SITE_ORIGIN } from "@/shared/siteOrigin";

type PageMeta = {
  /** ページの名前。「 | CANSHI」はここで付けるため、書かない */
  title: string;
  /**
   * クロールさせるページ（`public/robots.txt`）で true にし、クエリを除いたそのページの URL を canonical にする。
   *
   * 規約・ポリシーの `?callbackUrl=`、ヘルプの `?householdId=` のように、同じ内容をクエリ付きの URL でも
   * 開けるため、canonical がないとクエリ付きの URL を検索エンジンが別のページとして扱い、
   * 「重複しています。ユーザーにより、正規ページとして選択されていません」と判定される
   */
  canonical?: boolean;
  /** 検索の対象にしない */
  noindex?: boolean;
  /** 遷移先へ URL を送らない。URL にトークンが含まれるページで付ける */
  noReferrer?: boolean;
};

/**
 * ページの `meta`。どのページにも同じもの（共有したときのカードなど）は `src/app/root.tsx` に書く。
 * ページの中で読んだ名前などを title に入れるときは、`PageTitle` を使う
 */
export function pageMeta({
  title,
  canonical,
  noindex,
  noReferrer,
}: PageMeta): MetaFunction {
  return ({ location }) => {
    const descriptors: MetaDescriptor[] = [{ title: `${title} | CANSHI` }];
    if (canonical) {
      descriptors.push({
        tagName: "link",
        rel: "canonical",
        // 事前に描いた HTML では、パスの末尾に `/` が付く
        href: `${SITE_ORIGIN}${location.pathname.replace(/\/+$/, "")}`,
      });
    }
    if (noindex) {
      descriptors.push({ name: "robots", content: "noindex" });
    }
    if (noReferrer) {
      descriptors.push({ name: "referrer", content: "no-referrer" });
    }
    return descriptors;
  };
}
