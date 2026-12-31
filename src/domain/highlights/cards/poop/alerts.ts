import { countBar } from "../../bars";
import { usualInterval } from "../../calculations";
import type { HighlightChartValue } from "../../charts";
import { defineHighlightSet, type HighlightCard } from "../../definition";
import { formatCount } from "../../labels";
import { recordedDaysContent } from "../../recordedDays";
import { type HighlightPoopRecord, POOP_RECORD_DAYS } from "../../sources";

const MS_PER_HOUR = 60 * 60 * 1000;
const HOURS_PER_DAY = 24;
const MS_PER_DAY = HOURS_PER_DAY * MS_PER_HOUR;

/** 最後のうんちから時間がたったことを伝える日数。記録をやめた猫に出し続けない */
const ELAPSED_SHOWN_DAYS = 7;

/** きょうまでの 30 日間の記録。古い順で、1 つ以上ある */
type PoopRecords = readonly HighlightPoopRecord[];

/** 最後のうんちから、ふだんの間隔の 2 倍以上たっている */
const elapsed: HighlightCard<PoopRecords> = {
  kind: "poopElapsed",
  group: "attention",
  recordTypes: ["poop"],
  evaluate(records, { clock }) {
    const ats = occurredAtsOf(records);
    const latestAt = ats[ats.length - 1];
    // 1 日に何度も記録した日だけで「ふだん」が決まらないよう、直近の数回ではなく 30 日のすべてで平均する
    const usualMs = usualInterval(ats, ats.length);
    const usualHours = Math.round((usualMs ?? 0) / MS_PER_HOUR);
    if (usualMs === null || usualHours === 0) {
      return null;
    }
    // 1 日に何度もする猫で、夜のあいだに毎日出てしまわないよう、1 日に満たないうちは出さない
    const overdueAt = latestAt.getTime() + Math.max(usualMs * 2, MS_PER_DAY);
    if (
      !clock.hasPassed(new Date(overdueAt)) ||
      clock.hasPassed(new Date(overdueAt + ELAPSED_SHOWN_DAYS * MS_PER_DAY))
    ) {
      return null;
    }
    const elapsedHours = clock.hoursSince(latestAt);
    return {
      recordedAt: latestAt,
      text: `最後のうんちから、${formatCount(Math.floor(elapsedHours / HOURS_PER_DAY), "日")}たちました。`,
      chart: {
        type: "comparison",
        groups: [
          {
            title: null,
            bars: [
              hoursBar("いま", elapsedHours, true),
              hoursBar("ふだん", usualHours, false),
            ],
          },
        ],
        note: null,
      },
    };
  },
};

/** 血が混じっていた */
const blood: HighlightCard<PoopRecords> = {
  kind: "poopBlood",
  group: "attention",
  recordTypes: ["poop"],
  evaluate: (records, { today }) =>
    recordedDaysContent(
      "血が混じったうんち",
      occurredAtsOf(records.filter(({ hasBlood }) => hasBlood)),
      today,
      POOP_RECORD_DAYS,
    ),
};

/** 異物が混じっていた */
const foreignObject: HighlightCard<PoopRecords> = {
  kind: "poopForeignObject",
  group: "attention",
  recordTypes: ["poop"],
  evaluate: (records, { today }) =>
    recordedDaysContent(
      "異物が混じったうんち",
      occurredAtsOf(records.filter(({ hasForeignObject }) => hasForeignObject)),
      today,
      POOP_RECORD_DAYS,
    ),
};

/** いつもと違う色だった */
const unusualColor: HighlightCard<PoopRecords> = {
  kind: "poopUnusualColor",
  group: "attention",
  recordTypes: ["poop"],
  evaluate(records) {
    // 色は自由に入力するため、前後の空白を除いて、同じ文字のものだけを同じ色とみなす
    const colored = records.flatMap(({ occurredAt, color }) => {
      const name = color?.trim();
      return name ? [{ occurredAt, name }] : [];
    });
    const colors = [...Map.groupBy(colored, ({ name }) => name)]
      .map(([name, { length }]) => ({ name, count: length }))
      .sort((a, b) => b.count - a.count);
    const usual = colors[0];
    const latestUnusual = colored.findLast(({ name }) => name !== usual.name);
    // 半分に届かない色は、いちばん多くても「いつも」の色とは言えない
    if (!latestUnusual || usual.count * 2 <= colored.length) {
      return null;
    }
    return {
      recordedAt: latestUnusual.occurredAt,
      text: `いつもと違う色の記録が、${formatCount(colored.length - usual.count, "回")}ありました。`,
      chart: {
        type: "share",
        segments: colors.map((color) =>
          countBar(color.name, color.count, color !== usual),
        ),
      },
    };
  },
};

/** うんちのハイライトのうち、最近の記録で気にしておきたいことを伝えるもの */
export const POOP_ALERT_HIGHLIGHTS = defineHighlightSet<PoopRecords>(
  ({ poopRecords }) => (poopRecords.length > 0 ? poopRecords : null),
  [elapsed, blood, foreignObject, unusualColor],
);

function occurredAtsOf(records: PoopRecords): Date[] {
  return records.map(({ occurredAt }) => occurredAt);
}

function hoursBar(
  label: string,
  hours: number,
  isEmphasized: boolean,
): HighlightChartValue {
  return {
    label,
    value: hours,
    valueText: formatCount(hours, "時間"),
    isEmphasized,
  };
}
