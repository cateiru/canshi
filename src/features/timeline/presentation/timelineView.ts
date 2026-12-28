import {
  parseYm,
  toMonthDateRange,
  type YearMonth,
} from "@/features/shared/yearMonth";

type SearchParam = string | string[] | undefined;

export type TimelineView = {
  /** 表示する月 */
  month: YearMonth;
  /** 選んでいる日（YYYY-MM-DD）。月全体を表示しているときは null */
  selectedDate: string | null;
};

/**
 * URL の `?ym=…&date=…` から、表示する月と日を決める。どちらもない素の初期表示（メニューからの移動・
 * ブックマークなど）でだけ、`initialDate` の日を選んだ状態にする。カレンダーの中のリンクは必ず `ym` を付けるため、
 * 同じ日をもう一度押して絞り込みを解除したときとは区別できる
 */
export function resolveTimelineView(
  { ym, date }: { ym?: SearchParam; date?: SearchParam },
  initialDate: string,
): TimelineView {
  const [year, month] = initialDate.split("-").map(Number);
  const view = { year, month };
  if (ym === undefined && date === undefined) {
    return { month: view, selectedDate: initialDate };
  }
  const selectedMonth = parseYm(typeof ym === "string" ? ym : undefined, view);
  return {
    month: selectedMonth,
    selectedDate:
      typeof date === "string" && isDateInMonth(date, selectedMonth)
        ? date
        : null,
  };
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** 正しくない日付・ほかの月の日付（月を送った後に残った古い `date` など）は選ばない */
function isDateInMonth(date: string, month: YearMonth): boolean {
  const { from, to } = toMonthDateRange(month);
  return DATE_PATTERN.test(date) && date >= from && date <= to;
}
