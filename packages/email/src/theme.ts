/*
 * メールの色・文字・余白。メールアプリは CSS カスタムプロパティや color-mix() を解釈しないものが多いため、
 * アプリのデザイントークン（packages/shared/src/styles/tokens.css）のライトテーマの値を、計算済みの色で持つ。
 * トークンの色を変えたときは、ここもそろえる
 */

export const colors = {
  /** 文字（--color-ink） */
  ink: "#2e3142",
  /** 補助の文字（--color-ink-muted。ink を白に 78% 混ぜた色） */
  inkMuted: "#5c5e6c",
  /** カードの面（--color-bg） */
  surface: "#ffffff",
  /** ページの背景。アクセントカラー（--color-accent）を白に 10% 混ぜた色 */
  pageBackground: "#fdf5ef",
  /** カードを囲む枠。アクセントカラーを白に 30% 混ぜた色 */
  cardBorder: "#f9e0ce",
  /** お知らせの間の区切り線（--color-border-subtle。ink を白に 15% 混ぜた色） */
  divider: "#e0e0e3",
  /** 文中のリンク（--color-accent-strong のライトテーマの値） */
  link: "#9a4b13",
} as const;

/** 文字の種類（--font-sans）。Windows の Outlook などで日本語の字形が崩れないよう、Meiryo を足す */
export const fontFamily =
  'system-ui, -apple-system, "Hiragino Sans", "Yu Gothic UI", "Yu Gothic", Meiryo, "Noto Sans JP", sans-serif';

/** 文字の大きさ（--text-*） */
export const fontSizes = {
  lg: "20px",
  md: "17px",
  sm: "15px",
  xs: "12px",
} as const;

/** 行の高さ（--line-height-body・--line-height-heading） */
export const lineHeights = {
  body: "1.7",
  heading: "1.4",
} as const;

/** 角丸（--radius-base・--radius-lg） */
export const radii = {
  base: "8px",
  lg: "16px",
} as const;
