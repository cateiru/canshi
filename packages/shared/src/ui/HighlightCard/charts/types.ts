/** 図に描く値。文字は、単位や桁区切りまで付けたものを受け取り、部品の中では作らない */
export type HighlightChartValue = {
  label: string;
  value: number;
  valueText: string;
  /** 今回・いちばん多いものなど、目立たせる値。テーマカラーで描き、ほかは灰色にする */
  isEmphasized: boolean;
};

/** 日ごとの印 */
export type HighlightChartDay = {
  /** YYYY-MM-DD */
  date: string;
  isMarked: boolean;
};
