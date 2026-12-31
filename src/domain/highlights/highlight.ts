import { TIMELINE_RECORD_TYPES } from "@/domain/timeline/timelineEntry";
import type { HighlightChart } from "./charts";

/*
 * ハイライト。記録からわかったことを、1 枚のカードに 1 つずつ、文とグラフで伝える。
 *
 * 種類は 200 を超える前提で、すべてを並べた一覧や enum は作らない。1 種類ずつ `cards/` に定義し
 * （`defineHighlightSet`）、足すときに触る共通のファイルを少なくする。カードの足し方と、決めたことの理由は
 * `docs/context/highlights.md` にある
 */

/** カードのまとまり。並び順にだけ使い、画面では見出しを付けて分けない */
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

export type Highlight = {
  /** 種類を表す、変わらない名前（`shampooElapsed` など）。1 匹の猫に、同じ種類のカードは 1 枚までしか出さない */
  kind: string;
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
  /** 何のことを伝えているか（症状の名前など）。ほかのカードの `hides` で見分けるためだけに使う */
  topic?: string;
  /** 同じことを伝えることになるため、このカードを出すときは省くカード */
  hides?: readonly HighlightOverlap[];
  /**
   * まとまりに関係なく、いちばん上（`first`）・いちばん下（`last`）に出すとき。
   * `first` は誕生日の当日、`last` は「先週とほぼ同じです」のような、変化がないことを伝えるカードに付ける
   */
  placement?: "first" | "last";
};

/** 画面に渡す中身。JSON で残しておく（`cat_highlight_caches`）ため、JSON にすると形の変わる値（日時など）を入れない */
export type ShownHighlight = Pick<
  Highlight,
  "kind" | "group" | "recordTypes" | "text" | "chart"
>;

export const toShownHighlight = ({
  kind,
  group,
  recordTypes,
  text,
  chart,
}: Highlight): ShownHighlight => ({ kind, group, recordTypes, text, chart });

/** 省くカード。`topic` を書くと、同じもの（同じ症状など）のことを伝えているときだけ省く */
export type HighlightOverlap = Pick<Highlight, "kind" | "topic">;

/** 猫の詳細に出す件数。この件数までは、なるべく違う記録のカードを並べる */
export const LEADING_HIGHLIGHT_COUNT = 3;

/** まとまりの並び順。早めに見てほしいものから並べる */
const GROUP_ORDER: Record<HighlightGroup, number> = {
  attention: 1,
  difference: 2,
  milestone: 3,
  habit: 4,
};

const PLACEMENT_ORDER = { first: 0, last: 5 };

/** 同じことを伝えるカードを省き、見せたい順に並べる */
export function arrangeHighlights(
  highlights: readonly Highlight[],
): Highlight[] {
  return leadWithDifferentRecords(sortHighlights(omitOverlaps(highlights)));
}

/** ほかのカードと同じことを伝えるカードを省く。省かれたカードは、ほかのカードを省かない */
function omitOverlaps(highlights: readonly Highlight[]): Highlight[] {
  const isHiddenBy = (target: Highlight, { hides = [] }: Highlight) =>
    hides.some(
      ({ kind, topic }) =>
        kind === target.kind && (topic === undefined || topic === target.topic),
    );
  const hidden = new Set(
    highlights.filter((target) =>
      highlights.some((other) => isHiddenBy(target, other)),
    ),
  );
  return highlights.filter(
    (target) =>
      !highlights.some(
        (other) => !hidden.has(other) && isHiddenBy(target, other),
      ),
  );
}

/** まとまりの順に並べる。同じまとまりの中では、もとになった記録の新しい順（同じなら、渡した順） */
function sortHighlights(highlights: readonly Highlight[]): Highlight[] {
  const orderOf = ({ group, placement }: Highlight) =>
    placement ? PLACEMENT_ORDER[placement] : GROUP_ORDER[group];
  return [...highlights].sort(
    (a, b) =>
      orderOf(a) - orderOf(b) ||
      b.recordedAt.getTime() - a.recordedAt.getTime(),
  );
}

/**
 * 先頭の `LEADING_HIGHLIGHT_COUNT` 件を、1 つの記録から 1 枚ずつにする。残りは順番を変えずに後ろへ並べる。
 * 変化がないことを伝えるカードは、違う記録のものでも前に出さない
 */
function leadWithDifferentRecords(sorted: readonly Highlight[]): Highlight[] {
  const leading: Highlight[] = [];
  for (const highlight of sorted) {
    if (leading.length === LEADING_HIGHLIGHT_COUNT) {
      break;
    }
    const isSameRecord = leading.some(({ recordTypes }) =>
      recordTypes.some((type) => highlight.recordTypes.includes(type)),
    );
    if (!isSameRecord && highlight.placement !== "last") {
      leading.push(highlight);
    }
  }
  return [
    ...leading,
    ...sorted.filter((highlight) => !leading.includes(highlight)),
  ];
}
