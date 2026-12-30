import type { PoopRecord } from "@/db/schema";
import { addDays } from "@/domain/notifications/rules/localDate";
import {
  CONSISTENCY_LABEL,
  CONSISTENCY_ORDER,
} from "@/domain/poop-records/labels";
import {
  findSingleTop,
  isInPeriod,
  type Period,
  recentPeriod,
  toPercents,
} from "../../calculations";
import type { HighlightChartValue } from "../../charts";
import { defineHighlightSet, type HighlightCard } from "../../definition";
import { formatCount, formatTenths } from "../../labels";
import { type HighlightPoopRecord, POOP_RECORD_DAYS } from "../../sources";

const DAYS_PER_WEEK = 7;

/** 「ふつう」以外が続いたと伝えるのに要る回数 */
const MIN_UNUSUAL_RUN = 3;
/** 「ふつう」に戻ったと伝えるのに要る回数 */
const MIN_NORMAL_RUN = 5;
/** 2 週を比べるのに要る、それぞれの週の記録の数 */
const MIN_WEEK_RECORDS = 5;
/** 2 週の違いを伝えるのに要る、回数の差 */
const MIN_WEEK_DIFFERENCE = 2;
/** 割合を伝えるのに要る記録の数 */
const MIN_SHARE_RECORDS = 10;

type Consistency = PoopRecord["consistency"];

type ConsistencyInput = {
  /** きょうまでの 30 日間の記録。古い順で、1 つ以上ある */
  records: readonly HighlightPoopRecord[];
  /** いちばん新しい記録から続いている、「ふつう」どうし・「ふつう」以外どうしの記録。古い順 */
  currentRun: readonly HighlightPoopRecord[];
  /** `currentRun` の前に続いていた記録。古い順で、なければ空 */
  previousRun: readonly HighlightPoopRecord[];
};

/** 「ふつう」以外が続いている */
const unusualRun: HighlightCard<ConsistencyInput> = {
  kind: "poopUnusualConsistencyRun",
  group: "attention",
  recordTypes: ["poop"],
  evaluate({ currentRun, previousRun }, { today }) {
    const latestAt = currentRun[currentRun.length - 1].occurredAt;
    if (
      currentRun.some(isNormal) ||
      currentRun.length < MIN_UNUSUAL_RUN ||
      // 記録をやめた猫に出し続けない
      !isInPeriod(latestAt, recentPeriod(today, DAYS_PER_WEEK))
    ) {
      return null;
    }
    return {
      recordedAt: latestAt,
      text: `${quoteStates(currentRun)}が、${formatCount(currentRun.length, "回")}続きました。`,
      chart: {
        type: "share",
        segments: [
          ...toStateBars(previousRun, false),
          ...toStateBars(currentRun, true),
        ],
      },
    };
  },
};

/** 「ふつう」以外の回数が、前の 7 日と違う */
const weekChanged: HighlightCard<ConsistencyInput> = {
  kind: "poopConsistencyWeekChanged",
  group: "difference",
  recordTypes: ["poop"],
  evaluate({ records }, { today }) {
    const yesterday = addDays(today, -1);
    const recordsIn = (period: Period) =>
      records.filter(({ occurredAt }) => isInPeriod(occurredAt, period));
    const current = recordsIn(recentPeriod(yesterday, DAYS_PER_WEEK));
    const previous = recordsIn(recentPeriod(yesterday, DAYS_PER_WEEK, 1));
    if (
      current.length < MIN_WEEK_RECORDS ||
      previous.length < MIN_WEEK_RECORDS
    ) {
      return null;
    }
    // 良くなったことより悪くなったことを見落とさないよう、増えた状態を先に見る
    const [change] = CONSISTENCY_ORDER.filter((state) => state !== "normal")
      .map((state) => {
        const count = countState(current, state);
        const previousCount = countState(previous, state);
        return {
          state,
          count,
          previousCount,
          difference: count - previousCount,
        };
      })
      .filter(({ difference }) => Math.abs(difference) >= MIN_WEEK_DIFFERENCE)
      .sort(
        (a, b) =>
          Number(b.difference > 0) - Number(a.difference > 0) ||
          Math.abs(b.difference) - Math.abs(a.difference),
      );
    if (!change) {
      return null;
    }
    const { state, count, previousCount, difference } = change;
    return {
      recordedAt: current[current.length - 1].occurredAt,
      text: `「${CONSISTENCY_LABEL[state]}」が、前の7日より${formatCount(Math.abs(difference), "回")}${difference > 0 ? "増えて" : "減って"}います。`,
      chart: {
        type: "comparison",
        groups: [
          {
            title: null,
            bars: [
              countBar("この7日", count, true),
              countBar("前の7日", previousCount, false),
            ],
          },
        ],
        note: null,
      },
    };
  },
};

/** 「ふつう」以外のあと、「ふつう」が続いている */
const recovered: HighlightCard<ConsistencyInput> = {
  kind: "poopConsistencyRecovered",
  group: "difference",
  recordTypes: ["poop"],
  evaluate({ currentRun, previousRun }, { today }) {
    if (
      !currentRun.every(isNormal) ||
      currentRun.length < MIN_NORMAL_RUN ||
      previousRun.length === 0 ||
      // 続くかぎり出し続けないよう、伝える回数になった日から 7 日間だけにする
      !isInPeriod(
        currentRun[MIN_NORMAL_RUN - 1].occurredAt,
        recentPeriod(today, DAYS_PER_WEEK),
      )
    ) {
      return null;
    }
    const states = quoteStates(previousRun);
    const normalCount = formatCount(currentRun.length, "回");
    return {
      recordedAt: currentRun[currentRun.length - 1].occurredAt,
      text: `${states}のあと、${normalCount}続けて「${CONSISTENCY_LABEL.normal}」です。`,
      chart: {
        type: "count",
        filledCount: currentRun.length,
        outlinedCount: previousRun.length,
        note: `塗りは「${CONSISTENCY_LABEL.normal}」 ${normalCount}、枠はその前の${states} ${formatCount(previousRun.length, "回")}`,
      },
    };
  },
};

/** 30 日でいちばん多い状態と、その割合 */
const consistencyShare: HighlightCard<ConsistencyInput> = {
  kind: "poopConsistencyShare",
  group: "habit",
  recordTypes: ["poop"],
  evaluate({ records }) {
    const states = countStates(records);
    const top = findSingleTop(states, ({ count }) => count);
    if (records.length < MIN_SHARE_RECORDS || !top) {
      return null;
    }
    const percents = toPercents(states.map(({ count }) => count));
    const shares = states
      .map(({ state, count }, index) => ({
        state,
        count,
        percent: percents[index],
      }))
      .sort((a, b) => b.count - a.count);
    const label = `「${CONSISTENCY_LABEL[top.state]}」`;
    return {
      recordedAt: records[records.length - 1].occurredAt,
      text: `この${formatCount(POOP_RECORD_DAYS, "日")}は、${shares.length === 1 ? "すべて" : `${formatTenths(shares[0].percent)}が`}${label}でした。`,
      chart: {
        type: "share",
        segments: shares.map(({ state, count, percent }) => ({
          label: CONSISTENCY_LABEL[state],
          value: count,
          valueText: `${percent}%`,
          isEmphasized: state === top.state,
        })),
      },
    };
  },
};

/** うんちのハイライトのうち、状態（硬い・柔らかいなど）から決めるもの */
export const POOP_CONSISTENCY_HIGHLIGHTS = defineHighlightSet<ConsistencyInput>(
  ({ poopRecords }) => {
    if (poopRecords.length === 0) {
      return null;
    }
    const currentRun = latestRun(poopRecords);
    return {
      records: poopRecords,
      currentRun,
      previousRun: latestRun(poopRecords.slice(0, -currentRun.length)),
    };
  },
  [unusualRun, weekChanged, recovered, consistencyShare],
);

function isNormal({ consistency }: HighlightPoopRecord): boolean {
  return consistency === "normal";
}

/** いちばん新しい記録から続いている、「ふつう」どうし・「ふつう」以外どうしの記録 */
function latestRun(
  records: readonly HighlightPoopRecord[],
): readonly HighlightPoopRecord[] {
  const latest = records.at(-1);
  if (!latest) {
    return [];
  }
  const beforeRun = records.findLastIndex(
    (record) => isNormal(record) !== isNormal(latest),
  );
  return records.slice(beforeRun + 1);
}

function countState(
  records: readonly HighlightPoopRecord[],
  state: Consistency,
): number {
  return records.filter(({ consistency }) => consistency === state).length;
}

/** 記録のある状態と、その回数。画面の選択肢と同じ順に並べる */
function countStates(records: readonly HighlightPoopRecord[]) {
  return CONSISTENCY_ORDER.map((state) => ({
    state,
    count: countState(records, state),
  })).filter(({ count }) => count > 0);
}

/** 「「柔らかい」「液体」」のように、記録のある状態を並べる */
function quoteStates(records: readonly HighlightPoopRecord[]): string {
  return countStates(records)
    .map(({ state }) => `「${CONSISTENCY_LABEL[state]}」`)
    .join("");
}

function toStateBars(
  records: readonly HighlightPoopRecord[],
  isEmphasized: boolean,
): HighlightChartValue[] {
  return countStates(records).map(({ state, count }) =>
    countBar(CONSISTENCY_LABEL[state], count, isEmphasized),
  );
}

function countBar(
  label: string,
  count: number,
  isEmphasized: boolean,
): HighlightChartValue {
  return {
    label,
    value: count,
    valueText: formatCount(count, "回"),
    isEmphasized,
  };
}
