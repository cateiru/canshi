import { calculateAge } from "@/domain/cats/age";
import {
  addDays,
  addMonths,
  compareLocalDate,
  diffDays,
  type LocalDate,
  localDateToUtcMidnight,
} from "@/domain/notifications/rules/localDate";
import { isChangedBy } from "../../calculations";
import type { HighlightComparisonChart } from "../../charts";
import {
  defineHighlightSet,
  type HighlightCard,
  type HighlightContext,
} from "../../definition";
import { formatKilograms, formatMonthDay } from "../../labels";
import {
  describeMonths,
  findClosest,
  isRecent,
  toWeightInput,
  type Weight,
  type WeightInput,
  weightLineChart,
} from "./weights";

/** 「1ヶ月前」と「いま」の体重とみなす、記録の日のずれ */
const MONTH_TOLERANCE_DAYS = 14;

/** 体重がいちばん重い・軽いことを伝えるのに要る、記録のある日の数 */
const MIN_RECORD_DAYS = 6;
/** いちばん重い・軽い記録を伝える日数 */
const RECORD_SHOWN_DAYS = 7;

/** この 1 か月で、体重が大きく変わった */
const monthChanged: HighlightCard<WeightInput> = {
  kind: "weightMonthChanged",
  group: "attention",
  recordTypes: ["weight"],
  evaluate(input, context) {
    const monthAgo = findMonthAgo(input, context);
    if (!monthAgo) {
      return null;
    }
    const { days, latest } = input;
    const isToday = compareLocalDate(latest.day, context.today) === 0;
    return {
      recordedAt: latest.at,
      text: `この1ヶ月で${describeChange(monthAgo, latest)}。`,
      chart: weightLineChart(
        days.slice(days.indexOf(monthAgo)),
        formatMonthDay(monthAgo.day),
        isToday ? "きょう" : formatMonthDay(latest.day),
      ),
    };
  },
};

/** 前回の測定より、増えた・減った */
const sincePrevious: HighlightCard<WeightInput> = {
  kind: "weightSincePrevious",
  group: "difference",
  recordTypes: ["weight"],
  evaluate(input, context) {
    const { days, latest } = input;
    const previous = days.at(-2);
    if (
      !previous ||
      !isRecent(previous, context.today) ||
      previous.grams === latest.grams ||
      // 「この1ヶ月で」も前回と比べているなら、同じことを 2 枚で伝えることになる
      findMonthAgo(input, context) === previous
    ) {
      return null;
    }
    return {
      recordedAt: latest.at,
      text: `前回より${describeChange(previous, latest)}。`,
      chart: comparisonChart(
        [formatMonthDay(latest.day), latest],
        [formatMonthDay(previous.day), previous],
      ),
    };
  },
};

/** この半年で、増えた・減った。記録が半年に満たなければ、その月数で伝える */
const halfYearChanged: HighlightCard<WeightInput> = {
  kind: "weightHalfYearChanged",
  group: "difference",
  recordTypes: ["weight"],
  evaluate({ days, latest }, { today }) {
    const from = findClosest(days, addMonths(today, -6), {
      from: addMonths(today, -7),
      to: addMonths(latest.day, -3),
    });
    if (!from || !isRecent(latest, today) || from.grams === latest.grams) {
      return null;
    }
    const since = days.slice(days.indexOf(from));
    if (since.length < 3) {
      return null;
    }
    return {
      recordedAt: latest.at,
      text: `この${describeMonths(from.day, today)}で${describeChange(from, latest)}。`,
      chart: weightLineChart(since, null, null),
    };
  },
};

/** 1 年前より、増えた・減った */
const yearChanged: HighlightCard<WeightInput> = {
  kind: "weightYearChanged",
  group: "difference",
  recordTypes: ["weight"],
  evaluate({ days, latest }, { today }) {
    const yearAgo = findClosest(days, addMonths(today, -12), {
      from: addMonths(today, -13),
      to: addMonths(today, -11),
    });
    if (
      !yearAgo ||
      !isRecent(latest, today) ||
      yearAgo.grams === latest.grams
    ) {
      return null;
    }
    return {
      recordedAt: latest.at,
      text: `1年前より${describeChange(yearAgo, latest)}。`,
      chart: comparisonChart(["いま", latest], ["1年前", yearAgo]),
    };
  },
};

/** これまででいちばん重い・軽い体重になった */
const recordBroken: HighlightCard<WeightInput> = {
  kind: "weightRecordBroken",
  group: "difference",
  recordTypes: ["weight"],
  evaluate({ weights, days, latest }, { today }) {
    if (
      days.length < MIN_RECORD_DAYS ||
      diffDays(today, latest.day) >= RECORD_SHOWN_DAYS
    ) {
      return null;
    }
    // 同じ日に量り直したものも一覧には残っているため、日ごとにまとめる前の記録と比べる
    const others = weights.slice(0, -1).map(({ grams }) => grams);
    const isHeaviest = latest.grams > Math.max(...others);
    if (!isHeaviest && latest.grams >= Math.min(...others)) {
      return null;
    }
    const [{ day: firstDay }] = days;
    return {
      recordedAt: latest.at,
      text: `${formatKilograms(latest.grams)}は、これまででいちばん${isHeaviest ? "重い" : "軽い"}記録です。`,
      chart: weightLineChart(
        days,
        `${firstDay.year}年${firstDay.month}月`,
        "いま",
      ),
    };
  },
};

/** 体重のハイライトのうち、前の体重からの変化を伝えるもの */
export const WEIGHT_CHANGE_HIGHLIGHTS = defineHighlightSet<WeightInput>(
  ({ weightRecords }) => toWeightInput(weightRecords),
  [monthChanged, sincePrevious, halfYearChanged, yearChanged, recordBroken],
);

/**
 * 最後の測定までに体重が 5% 以上変わっていれば、1 か月前の測定。ちょうど 1 か月前の記録がなくても、前後 14 日
 * までなら 1 か月前とみなす
 */
function findMonthAgo(
  { days, latest }: WeightInput,
  { cat, today }: HighlightContext,
): Weight | null {
  const target = addMonths(today, -1);
  const monthAgo = findClosest(days, target, {
    from: addDays(target, -MONTH_TOLERANCE_DAYS),
    to: addDays(target, MONTH_TOLERANCE_DAYS),
  });
  if (
    !monthAgo ||
    diffDays(today, latest.day) > MONTH_TOLERANCE_DAYS ||
    !isChangedBy(0.05, latest.grams, monthAgo.grams) ||
    // 子ねこが育って増えるのは、ふつうのこと。減ったときは、子ねこでも伝える
    (latest.grams > monthAgo.grams &&
      isUnderOneYear(cat.birthDate, monthAgo.day))
  ) {
    return null;
  }
  return monthAgo;
}

/** その日に、まだ 1 歳になっていないか。生年月日がなければ、子ねことはみなさない */
function isUnderOneYear(birthDate: string | null, day: LocalDate): boolean {
  return (
    birthDate !== null &&
    calculateAge(birthDate, localDateToUtcMidnight(day)).years < 1
  );
}

/** 「0.25kg減りました」 */
function describeChange(from: Weight, to: Weight): string {
  const difference = to.grams - from.grams;
  return `${formatKilograms(Math.abs(difference))}${difference > 0 ? "増えました" : "減りました"}`;
}

/** 体重を比べる横棒。はじめの 1 本（今の体重）を強調する */
function comparisonChart(
  ...bars: [label: string, weight: Weight][]
): HighlightComparisonChart {
  return {
    type: "comparison",
    groups: [
      {
        title: null,
        bars: bars.map(([label, { grams }], index) => ({
          label,
          value: grams / 1000,
          valueText: formatKilograms(grams),
          isEmphasized: index === 0,
        })),
      },
    ],
    note: null,
  };
}
