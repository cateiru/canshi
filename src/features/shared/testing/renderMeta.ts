import type { MetaFunction } from "react-router";

/** ページの `meta` が、`url`（パスとクエリ）を開いたときに `<head>` へ入れるもの */
export function renderMeta(meta: MetaFunction, url: string) {
  const { pathname, search } = new URL(url, "http://localhost");
  return meta({ location: { pathname, search }, params: {} } as Parameters<
    typeof meta
  >[0]);
}
