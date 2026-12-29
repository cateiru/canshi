export type FeedingRecordDateGroup<T> = {
  /** YYYY-MM-DD */
  dateKey: string;
  records: T[];
};

/**
 * 新しい順に並んだごはんの記録を、一覧に日付区切りを表示するために日付単位でまとめる。
 * 同じ日付の記録が連続している間だけ同じグループへまとめる（呼び出し側で並べ替えは行わない）。
 */
export function groupRecordsByDate<T extends { occurredDate: string }>(
  records: T[],
): FeedingRecordDateGroup<T>[] {
  const groups: FeedingRecordDateGroup<T>[] = [];

  for (const record of records) {
    const lastGroup = groups.at(-1);
    if (lastGroup?.dateKey === record.occurredDate) {
      lastGroup.records.push(record);
    } else {
      groups.push({ dateKey: record.occurredDate, records: [record] });
    }
  }

  return groups;
}
