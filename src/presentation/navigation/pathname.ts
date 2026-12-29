/** パスの末尾の `/` を除く（`/` だけのパスはそのまま） */
export function trimTrailingSlash(pathname: string) {
  return pathname.replace(/(.)\/+$/, "$1");
}
