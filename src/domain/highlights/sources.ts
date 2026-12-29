import type { FeedingSchedule } from "@/db/schema";
import type { FeedingEstimateRecord } from "@/domain/feeding-records/calculations";
import type { ResolvedNotificationSettings } from "@/domain/notifications/rules";

/** ごはんの記録を読む日数。きょうと、きのうまでの 4 週間 */
export const FEEDING_RECORD_DAYS = 1 + 4 * 7;

/** はじめて記録したごはん商品を伝える日数 */
export const NEW_FOOD_PRODUCT_DAYS = 14;

/** はじめて記録したごはん商品 */
export type NewFoodProduct = {
  name: string;
  /** この商品を、はじめて記録した日時 */
  startedAt: Date;
  /** 商品を問わず、この猫のごはんをはじめて記録した日時 */
  feedingSince: Date;
};

/**
 * ハイライトを決めるのに使う、1 匹の猫の記録と設定。どのカードからも使えるよう、カードごとではなく
 * 記録ごとに 1 つにする。読み取りは `src/infrastructure/highlights/sources/` に書く
 */
export type HighlightSources = {
  /** 通知の設定。掃除対象ごとの設定は含まない */
  notificationSettings: ResolvedNotificationSettings;
  /** きょうまでの `FEEDING_RECORD_DAYS` 日間の、ごはんの記録。順番は決まっていない */
  feedingRecords: readonly FeedingEstimateRecord[];
  /** 猫のいる家の「ごはんの時間」。順番は決まっていない */
  feedingSchedules: readonly Pick<
    FeedingSchedule,
    "time" | "remindIfNotRecorded"
  >[];
  /** きょうまでの `NEW_FOOD_PRODUCT_DAYS` 日間に、はじめて記録したごはん商品。新しく始めた順 */
  newFoodProducts: readonly NewFoodProduct[];
  /** シャンプーした日時。古い順で、きょうまでのもの */
  shampooPerformedAts: readonly Date[];
};
