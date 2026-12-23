/**
 * 規約・ポリシーのページのパンくずの、ページ自身より前の項目。未ログインではトップ・設定を開けないため、
 * ログイン画面（`loginHref`）へ戻れるようにする
 */
export function legalBreadcrumbParents(loginHref: string | undefined) {
  return loginHref
    ? [{ label: "ログイン", href: loginHref }]
    : [
        { label: "トップ", href: "/cats" },
        { label: "設定", href: "/settings" },
      ];
}
