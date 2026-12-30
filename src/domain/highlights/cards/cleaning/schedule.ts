import {
  compareLocalDate,
  diffDays,
  getNaiveLocalDateParts,
  type LocalDate,
} from "@/domain/notifications/rules/localDate";
import { latestOf } from "../../calculations";
import type { HighlightListChart } from "../../charts";
import { defineHighlightSet, type HighlightCard } from "../../definition";
import { formatCount, formatMonthDay, quoteNames } from "../../labels";
import type { HighlightCleaningTarget, HighlightSources } from "../../sources";
import { dueDayAfter, restDaysAfter } from "./targets";

/** 一覧に並べる対象の数の上限 */
const MAX_LISTED_TARGETS = 5;
/** 記録がないことを伝えるのに要る、対象を追加してからの日数 */
const UNRECORDED_DAYS = 7;
/** 記録がないことを伝える日数。追加しただけで使っていない対象のことを、伝え続けない */
const UNRECORDED_SHOWN_DAYS = 30;

type ScheduleInput = {
  targets: readonly HighlightCleaningTarget[];
  /** 次の予定日がある対象。予定日の早い順 */
  planned: readonly PlannedTarget[];
};

type PlannedTarget = {
  name: string;
  lastPerformedAt: Date;
  dueDay: LocalDate;
  /** 予定日までの日数。過ぎていれば負の数 */
  restDays: number;
  isPerformedToday: boolean;
};

/** 予定日を過ぎている */
const overdue: HighlightCard<ScheduleInput> = {
  kind: "cleaningOverdue",
  group: "attention",
  recordTypes: ["cleaning"],
  evaluate({ planned }) {
    // 当日は、まだ過ぎたとは言わない（`due` で伝える）
    const longest = planned.at(0);
    if (!longest || longest.restDays >= 0) {
      return null;
    }
    return {
      recordedAt: longest.lastPerformedAt,
      text: `「${longest.name}」の掃除が、予定日を${formatCount(-longest.restDays, "日")}過ぎています。`,
      chart: listChart(planned, ({ restDays }) => ({
        valueText: describeRestDays(restDays),
        isEmphasized: restDays < 0,
      })),
    };
  },
};

/** 予定日が、きょうかあした */
const due: HighlightCard<ScheduleInput> = {
  kind: "cleaningDue",
  group: "milestone",
  recordTypes: ["cleaning"],
  evaluate({ planned }) {
    const upcoming = planned.filter(({ restDays }) => restDays >= 0);
    // 毎日の対象は、掃除するとすぐに次の予定日があしたになる。伝え続けないよう、きょう掃除したものは除く
    const candidates = upcoming.filter(
      ({ restDays, isPerformedToday }) =>
        restDays === 0 || (restDays === 1 && !isPerformedToday),
    );
    if (candidates.length === 0) {
      return null;
    }
    const [{ restDays: nearest }] = candidates;
    const targets = candidates.filter(({ restDays }) => restDays === nearest);
    return {
      recordedAt: latestOf(
        targets.map(({ lastPerformedAt }) => lastPerformedAt),
      ),
      text: `${quoteNames(targets)}は、${describeDueDay(targets[0])}が掃除の予定日です。`,
      chart: listChart(
        // 文に書いた対象が、一覧の上限で隠れないようにする
        [...targets, ...upcoming.filter((target) => !targets.includes(target))],
        (target) => ({
          valueText: describeDueDay(target),
          isEmphasized: targets.includes(target),
        }),
      ),
    };
  },
};

/** 対象を追加したまま、1 度も記録していない */
const unrecorded: HighlightCard<ScheduleInput> = {
  kind: "cleaningUnrecorded",
  group: "habit",
  recordTypes: ["cleaning"],
  evaluate({ targets }, { today }) {
    const unused = targets.filter(({ lastPerformedAt, createdAt }) => {
      const elapsedDays = diffDays(today, getNaiveLocalDateParts(createdAt));
      return (
        lastPerformedAt === null &&
        elapsedDays >= UNRECORDED_DAYS &&
        elapsedDays < UNRECORDED_DAYS + UNRECORDED_SHOWN_DAYS
      );
    });
    return unused.length === 0
      ? null
      : {
          recordedAt: latestOf(unused.map(({ createdAt }) => createdAt)),
          text: `${quoteNames(unused)}は、まだ掃除の記録がありません。`,
          chart: null,
        };
  },
};

/** 掃除のハイライトのうち、次の予定日と、記録のない対象を伝えるもの */
export const CLEANING_SCHEDULE_HIGHLIGHTS = defineHighlightSet<ScheduleInput>(
  ({ cleaningTargets: targets, notificationSettings }, { today }) =>
    targets.length > 0
      ? { targets, planned: listPlanned(targets, notificationSettings, today) }
      : null,
  [overdue, due, unrecorded],
);

/** 次の予定日がある対象を、予定日の早い順に並べる。掃除の通知をオフにした対象は除く */
function listPlanned(
  targets: readonly HighlightCleaningTarget[],
  { cleaningDue }: HighlightSources["notificationSettings"],
  today: LocalDate,
): PlannedTarget[] {
  return targets
    .flatMap((target) => {
      const { id, name, lastPerformedAt } = target;
      const isNotified = cleaningDue.get(id)?.isEnabled ?? true;
      if (!isNotified || lastPerformedAt === null) {
        return [];
      }
      const lastDay = getNaiveLocalDateParts(lastPerformedAt);
      const restDays = restDaysAfter(target, lastDay, today);
      return restDays === null
        ? []
        : {
            name,
            lastPerformedAt,
            dueDay: dueDayAfter(target, lastDay),
            restDays,
            isPerformedToday: compareLocalDate(lastDay, today) === 0,
          };
    })
    .sort((a, b) => a.restDays - b.restDays);
}

/** 対象の一覧。同じ名前の対象は見分けられないため、先に並ぶものだけを出す */
function listChart(
  targets: readonly PlannedTarget[],
  describe: (
    target: PlannedTarget,
  ) => Pick<HighlightListChart["items"][number], "valueText" | "isEmphasized">,
): HighlightListChart {
  return {
    type: "list",
    items: targets
      .filter(
        ({ name }, index) =>
          targets.findIndex((target) => target.name === name) === index,
      )
      .slice(0, MAX_LISTED_TARGETS)
      .map((target) => ({ label: target.name, ...describe(target) })),
  };
}

/** 「3日前」「きょう」「あと1日」 */
function describeRestDays(restDays: number): string {
  if (restDays === 0) {
    return "きょう";
  }
  return restDays < 0
    ? formatCount(-restDays, "日前")
    : `あと${formatCount(restDays, "日")}`;
}

/** 「きょう」「あした」「12月25日」 */
function describeDueDay({ restDays, dueDay }: PlannedTarget): string {
  return ["きょう", "あした"].at(restDays) ?? formatMonthDay(dueDay);
}
