import type { ResolvedNotificationSettings } from "@/domain/notifications/rules";

/**
 * ハイライトを決めるのに使う、1 匹の猫の記録と設定。どのカードからも使えるよう、カードごとではなく
 * 記録ごとに 1 つにする。読み取りは `src/infrastructure/highlights/sources/` に書く
 */
export type HighlightSources = {
  /** 通知の設定。掃除対象ごとの設定は含まない */
  notificationSettings: ResolvedNotificationSettings;
  /** シャンプーした日時。古い順で、きょうまでのもの */
  shampooPerformedAts: readonly Date[];
};
