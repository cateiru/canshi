export type TimelineHrefParams = {
  ym: string;
  /** 指定すると、その日付（YYYY-MM-DD）に絞り込むリンクになる */
  date?: string;
};

/** 月（と日）を選んだタイムラインの、先頭のページの URL */
export function buildTimelineHref(
  catId: string,
  { ym, date }: TimelineHrefParams,
): string {
  const searchParams = new URLSearchParams({ ym, ...(date && { date }) });
  return `/cats/${catId}/timeline?${searchParams}`;
}
