import type { Cat } from "@/db/schema";
import { isMemorialCat } from "@/domain/cats/memorial";
import type { ResolvedNotificationSettings } from "@/domain/notifications/rules";
import { getNaiveLocalDateParts } from "@/domain/notifications/rules/localDate";
import { type Highlight, sortHighlights } from "./highlight";
import { evaluateShampooHighlights } from "./shampoo";

/** ハイライトを決めるのに使う、猫の記録と設定（`src/infrastructure/highlights/queries.ts` で読む） */
export type HighlightSources = {
  /** シャンプーした日時。古い順で、きょうまでのもの */
  shampooPerformedAts: readonly Date[];
  /** 通知の設定。掃除対象ごとの設定は含まない */
  notificationSettings: ResolvedNotificationSettings;
};

/**
 * 猫のハイライトを、見せたい順にすべて返す。出す条件を満たすものがなければ空になる。
 * `now` は記録の日時と同じ naive UTC（`getNaiveUtcNow`）で渡す
 */
export function evaluateHighlights(
  cat: Pick<Cat, "memorialDate">,
  { shampooPerformedAts, notificationSettings }: HighlightSources,
  now: Date,
): Highlight[] {
  // メモリーへ移した猫には、体調や変化のカードを出さない
  if (isMemorialCat(cat)) {
    return [];
  }
  const today = getNaiveLocalDateParts(now);
  return sortHighlights(
    evaluateShampooHighlights(today, {
      performedAts: shampooPerformedAts,
      elapsedSetting: notificationSettings.shampooElapsed,
    }),
  );
}
