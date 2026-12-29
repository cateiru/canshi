import type { FeedingEstimateRecord } from "@/domain/feeding-records/calculations";
import type { ResolvedNotificationSettings } from "@/domain/notifications/rules";

/** ごはんの記録を読む日数。きょうと、きのうまでの 4 週間 */
export const FEEDING_RECORD_DAYS = 1 + 4 * 7;

/**
 * ハイライトを決めるのに使う、1 匹の猫の記録と設定。どのカードからも使えるよう、カードごとではなく
 * 記録ごとに 1 つにする。読み取りは `src/infrastructure/highlights/sources/` に書く
 */
export type HighlightSources = {
  /** 通知の設定。掃除対象ごとの設定は含まない */
  notificationSettings: ResolvedNotificationSettings;
  /** きょうまでの `FEEDING_RECORD_DAYS` 日間の、ごはんの記録。順番は決まっていない */
  feedingRecords: readonly FeedingEstimateRecord[];
  /** シャンプーした日時。古い順で、きょうまでのもの */
  shampooPerformedAts: readonly Date[];
};
