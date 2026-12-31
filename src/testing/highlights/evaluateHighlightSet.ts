import { expect } from "vitest";
import type { Cat } from "@/db/schema";
import { createHighlightClock } from "@/domain/highlights/clock";
import type { HighlightSet } from "@/domain/highlights/definition";
import {
  type Highlight,
  toShownHighlight,
} from "@/domain/highlights/highlight";
import type { HighlightSources } from "@/domain/highlights/sources";
import { parseDateOnly } from "@/domain/notifications/rules/localDate";
import { resolveNotificationSettings } from "@/infrastructure/notifications/queries";
import { combineDateTimeUtc } from "@/shared/datetime";

/** 記録が 1 つもなく、通知の設定が既定値の猫 */
const EMPTY_SOURCES: HighlightSources = {
  notificationSettings: resolveNotificationSettings([], []),
  feedingRecords: [],
  earlierCalorieDays: [],
  feedingMonths: [],
  feedingSchedules: [],
  newFoodProducts: [],
  poopRecords: [],
  waterRecords: [],
  waterMonths: [],
  weightRecords: [],
  vomitRecords: [],
  symptoms: [],
  symptomStatusChanges: [],
  medications: [],
  medicationDoses: [],
  endedMedicationDays: [],
  hospitalVisits: [],
  expenses: [],
  brushingRecords: [],
  shampooPerformedAts: [],
  cleaningTargets: [],
  memos: [],
  memoLabels: [],
  recordedDates: [],
  recordCounts: { total: 0, previous: 0 },
  familyRecords: null,
};

type EvaluateOptions = {
  /** きょう（`YYYY-MM-DD`） */
  today: string;
  /** 今の時刻（`HH:MM`）。時刻で変わるカードだけに渡す */
  time?: string;
  cat?: Partial<Cat>;
  /** 条件に関わる記録だけを渡す。ほかは、記録がないものとして扱う */
  sources?: Partial<HighlightSources>;
  /** 条件に関わる設定だけを渡す。ほかは既定値にする */
  settings?: Partial<HighlightSources["notificationSettings"]>;
};

/** テスト用に、記録と「きょう」を決めてカードの組を求める。求められなかったカードがあれば失敗させる */
export function evaluateHighlightSet(
  { evaluate }: HighlightSet,
  { today, time = "00:00", cat, sources, settings }: EvaluateOptions,
): Highlight[] {
  const highlights = evaluate(
    {
      ...EMPTY_SOURCES,
      ...sources,
      notificationSettings: {
        ...EMPTY_SOURCES.notificationSettings,
        ...settings,
      },
    },
    {
      cat: { memorialDate: null, ...cat } as Cat,
      today: parseDateOnly(today),
      clock: createHighlightClock(combineDateTimeUtc(today, time)),
    },
    (error) => {
      throw error;
    },
  );
  // 求めたものは JSON で残して使い回すため、日時のように、JSON にすると形の変わる値を入れない
  for (const shown of highlights.map(toShownHighlight)) {
    expect(JSON.parse(JSON.stringify(shown))).toStrictEqual(shown);
  }
  return highlights;
}
