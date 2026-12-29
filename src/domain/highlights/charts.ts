/*
 * ハイライトのカードに描くグラフ。見た目ではなく値で持ち、色・大きさ・どのラベルを間引くかは画面が決める。
 *
 * 表示する文字（`label`・`valueText` など）は、Web とスマホアプリで同じになるよう、単位も付けて作っておく。
 * `value` は棒の長さなどを描くための数で、文字にして表示しない
 */

/** 名前と大きさを持つ 1 本（棒・割合の帯の 1 区切りなど） */
export type HighlightChartValue = {
  /** 「今回」「ドライ」など */
  label: string;
  value: number;
  /** 表示する値。「82日」など */
  valueText: string;
  /** 強調するか（強調するものはテーマカラー、ほかは灰色で描く） */
  isEmphasized: boolean;
};

/** 日ごとの印 */
export type HighlightChartDay = {
  /** YYYY-MM-DD */
  date: string;
  isMarked: boolean;
};

/** 比較の横棒。「カロリー」「食べた量」のように、2 組を並べることもある */
export type HighlightComparisonChart = {
  type: "comparison";
  groups: {
    /** 組の名前。1 組だけのときは null */
    title: string | null;
    bars: HighlightChartValue[];
  }[];
  /** 下に添える補足。「食べた量は58g（前の7日は62g）」など */
  note: string | null;
};

/** 縦棒。曜日・週・月・記録ごとに、時間の順に並べる */
export type HighlightColumnChart = {
  type: "column";
  columns: {
    label: string;
    /** まだ来ていない月や、記録が足りず求められない日は null（0 とは区別する） */
    value: number | null;
    valueText: string | null;
    isEmphasized: boolean;
  }[];
  /** 平均の点線を引く値。引かないときは null */
  average: number | null;
  note: string | null;
};

/** 日ごとの帯。期間の日をすべて並べ、印のある日を高くする */
export type HighlightDayChart = {
  type: "day";
  days: HighlightChartDay[];
  startLabel: string;
  endLabel: string;
  /** 印のある日の下に添える文字。「12月17日」「10月4日から10日」など */
  markedLabel: string | null;
};

/** 割合の帯。1 本を区切り、下に内訳を並べる */
export type HighlightShareChart = {
  type: "share";
  segments: HighlightChartValue[];
};

/** 曜日の丸。7 日分を並べ、印のある日を塗る */
export type HighlightWeekdayChart = {
  type: "weekday";
  days: HighlightChartDay[];
  /** 印のある日の丸の中に描くもの。`fill` は塗るだけ */
  mark: HighlightWeekdayMark;
};

export const HIGHLIGHT_WEEKDAY_MARKS = ["fill", "check", "cross"] as const;
export type HighlightWeekdayMark = (typeof HIGHLIGHT_WEEKDAY_MARKS)[number];

/** 回数の四角。1 回を 1 つの四角にし、塗りと枠で分ける */
export type HighlightCountChart = {
  type: "count";
  filledCount: number;
  outlinedCount: number;
  /** 塗りと枠の意味。「塗りは時間どおり 13回、枠はそれ以外 1回」など */
  note: string | null;
};

/** 進み具合の線。始まりから終わりまでの、今の位置に印を付ける */
export type HighlightProgressChart = {
  type: "progress";
  startLabel: string;
  /** 印の下の文字。「きょう」など */
  currentLabel: string;
  endLabel: string;
  /** 印の位置。始まりが 0、終わりが 1 */
  progress: number;
};

/** 時刻の線。0 時から 24 時までの線の上に、記録の時刻を点で置く */
export type HighlightTimeChart = {
  type: "time";
  /** HH:MM */
  times: string[];
};

/** 項目の一覧。印・名前・値の行を並べる */
export type HighlightListChart = {
  type: "list";
  items: Omit<HighlightChartValue, "value">[];
};

/** 順位の横棒。大きい順に並べる */
export type HighlightRankingChart = {
  type: "ranking";
  items: HighlightChartValue[];
};

/** 折れ線。「カロリー」「体重」のように、2 段にすることもある */
export type HighlightLineChart = {
  type: "line";
  lines: {
    /** 段の名前。1 段だけのときは null */
    title: string | null;
    /** 古い順。横の位置は日付で決まる。値の文字は、始めと終わりの点だけに出す */
    points: {
      /** YYYY-MM-DD */
      date: string;
      value: number;
      valueText: string;
    }[];
    startLabel: string | null;
    endLabel: string | null;
    /** 背景に付ける幅。付けないときは null */
    band: { min: number; max: number } | null;
  }[];
};

/** BCS の段階。1〜5 の枠を並べ、今回を塗り、前回を点線にする */
export type HighlightBcsChart = {
  type: "bcs";
  score: number;
  previousScore: number | null;
  note: string | null;
};

/** メモの引用 */
export type HighlightMemoChart = {
  type: "memo";
  body: string;
  /** 日付とラベル。「2025年12月22日・日常」など */
  caption: string;
};

export type HighlightChart =
  | HighlightComparisonChart
  | HighlightColumnChart
  | HighlightDayChart
  | HighlightShareChart
  | HighlightWeekdayChart
  | HighlightCountChart
  | HighlightProgressChart
  | HighlightTimeChart
  | HighlightListChart
  | HighlightRankingChart
  | HighlightLineChart
  | HighlightBcsChart
  | HighlightMemoChart;

export type HighlightChartType = HighlightChart["type"];
