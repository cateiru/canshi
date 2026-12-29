import { formatLegalDate } from "./document";

/** 制定日・改定日など、規約・ポリシーの日付（`YYYY-MM-DD` を「2026年12月10日」にして出す） */
export function LegalDate({ date }: { date: string }) {
  return <time dateTime={date}>{formatLegalDate(date)}</time>;
}
