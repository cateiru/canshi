import { TIMELINE_RECORD_TYPES } from "@/domain/timeline/timelineEntry";
import type { HighlightChart } from "./charts";

/*
 * ハイライト。記録からわかったことを、1 枚のカードに 1 つずつ、文とグラフで伝える。
 *
 * 出す条件と文は、記録ごとのファイル（`./shampoo.ts` など）の純粋な関数で決める。カードの足し方と、
 * 決めたことの理由は `docs/context/highlights.md` にある
 */

/** カードのまとまり。すべてを見るページの見出しと、並び順に使う */
export const HIGHLIGHT_GROUPS = [
  /** 気にしておきたいこと */
  "attention",
  /** いつもとの違い */
  "difference",
  /** 習慣と傾向 */
  "habit",
  /** 節目と予定 */
  "milestone",
] as const;

export type HighlightGroup = (typeof HIGHLIGHT_GROUPS)[number];

/** 何の記録からわかったことか。カードの見出し（アイコンと名前）と、押したときに移る先に使う */
export const HIGHLIGHT_RECORD_TYPES = [
  ...TIMELINE_RECORD_TYPES,
  /** 記録の続き */
  "recordStreak",
  /** 記録の数 */
  "recordCount",
  /** 家族の記録 */
  "family",
] as const;

export type HighlightRecordType = (typeof HIGHLIGHT_RECORD_TYPES)[number];

/** カードの種類と、その説明。1 匹の猫に、同じ種類のカードは 1 枚までしか出さない */
export const HIGHLIGHT_KINDS = {
  shampooIntervalExceeded:
    "前回のシャンプーから、ふだんの間隔より長くたっている",
  shampooYearCount: "ことしシャンプーした回数",
  shampooUsualInterval: "ふだん何日ごとにシャンプーしているか",
  shampooElapsed:
    "前回のシャンプーから、通知の設定の「シャンプーの時期」の期間がたった",
} as const;

export type HighlightKind = keyof typeof HIGHLIGHT_KINDS;

export type Highlight = {
  kind: HighlightKind;
  group: HighlightGroup;
  /** 1 つか 2 つ。2 つの記録をまたぐカードでは、先に書いたほうの一覧へ移る */
  recordTypes:
    | readonly [HighlightRecordType]
    | readonly [HighlightRecordType, HighlightRecordType];
  text: string;
  /** 文だけのカードでは null */
  chart: HighlightChart | null;
  /** もとになった記録のうち、いちばん新しいものの日時（naive UTC）。並べるためだけに使う */
  recordedAt: Date;
  /**
   * まとまりに関係なく、いちばん上（`first`）・いちばん下（`last`）に出すとき。
   * `first` は誕生日の当日、`last` は「先週とほぼ同じです」のような、変化がないことを伝えるカードに付ける
   */
  placement?: "first" | "last";
};

/** まとまりの並び順。見出しの順（`HIGHLIGHT_GROUPS`）とは違い、早めに見てほしいものから並べる */
const GROUP_ORDER: Record<HighlightGroup, number> = {
  attention: 1,
  difference: 2,
  milestone: 3,
  habit: 4,
};

const PLACEMENT_ORDER = { first: 0, last: 5 };

/** 見せたい順に並べる。同じまとまりの中では、もとになった記録の新しい順（同じなら、渡した順） */
export function sortHighlights(highlights: readonly Highlight[]): Highlight[] {
  const orderOf = ({ group, placement }: Highlight) =>
    placement ? PLACEMENT_ORDER[placement] : GROUP_ORDER[group];
  return [...highlights].sort(
    (a, b) =>
      orderOf(a) - orderOf(b) ||
      b.recordedAt.getTime() - a.recordedAt.getTime(),
  );
}
