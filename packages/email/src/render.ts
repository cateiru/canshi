import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

/**
 * 先頭に付ける DOCTYPE。React Email の `render` と同じく、多くのメールアプリが前提にしている XHTML 1.0
 * Transitional にする
 */
const DOCTYPE =
  '<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">';

/**
 * React 19 が `<img>` を描くときに `<head>` へ足す画像の先読み（`<link rel="preload" as="image">`）。
 * メールでは意味がないため除く。属性の値の `>` は React が `&gt;` にするため、`[^>]*` で 1 つのタグに収まる
 */
const IMAGE_PRELOAD_LINK =
  /<link\b[^>]*\brel="preload"[^>]*\bas="image"[^>]*\/?>/g;

/**
 * React Email のコンポーネントで書いたメールを、送れる HTML にする。
 *
 * React Email の `render` は使わない。`render` は整形（`pretty`）のための Prettier と、テキストにするための
 * html-to-text を読み込むため、Worker にバンドルすると 300KB ほど大きくなる。メールは送るだけで整形はいらず、
 * テキストの本文は別に作っている（src/features/email-notifications/domain/emailMessage.ts）ため、React の
 * `renderToStaticMarkup` で HTML にして、`render` と同じ後始末だけをする
 */
export function renderEmail(element: ReactElement): string {
  const html = renderToStaticMarkup(element).replace(IMAGE_PRELOAD_LINK, "");
  return `${DOCTYPE}${html}`;
}
