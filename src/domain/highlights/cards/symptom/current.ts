import {
  compareLocalDate,
  diffDays,
  type LocalDate,
} from "@/domain/notifications/rules/localDate";
import { STATUS_LABEL } from "@/domain/symptoms/labels";
import {
  distinctDays,
  isInPeriod,
  isSameMonth,
  latestOf,
  recentPeriod,
} from "../../calculations";
import { defineHighlightSet, type HighlightCard } from "../../definition";
import { formatCount } from "../../labels";
import {
  countByMonth,
  monthlyCountChart,
  sumCounts,
} from "../../monthlyCounts";
import {
  type SymptomWithHistory,
  symptomDayChart,
  toSymptoms,
} from "./symptoms";

/** 一覧に並べる症状の数の上限 */
const MAX_LISTED_SYMPTOMS = 5;
/** くり返していると伝えるのに要る、この 1 年の回数 */
const MIN_YEAR_COUNT = 2;
/** くり返していることを、いちばん新しい発症から伝える日数 */
const REPEATED_SHOWN_DAYS = 30;

type CurrentInput = {
  /** すべての症状。発症の古い順で、1 つ以上ある */
  symptoms: readonly SymptomWithHistory[];
  /** 解消していない症状。同じ名前のものは 1 つにまとめてある。継続中のものから、長く続いている順 */
  unresolved: readonly SymptomWithHistory[];
};

/** 解消していない症状が 1 つある。2 つ以上あるときは `multipleUnresolved` で伝える */
const unresolved: HighlightCard<CurrentInput> = {
  kind: "symptomUnresolved",
  group: "attention",
  recordTypes: ["symptom"],
  evaluate({ unresolved }, { today }) {
    if (unresolved.length !== 1) {
      return null;
    }
    const [symptom] = unresolved;
    const elapsedDays = diffDays(today, symptom.startDay);
    if (elapsedDays < 1) {
      return null;
    }
    return {
      recordedAt: symptom.onsetAt,
      text: describeElapsed(symptom, formatCount(elapsedDays, "日")),
      chart: symptomDayChart(symptom.startDay, null, today),
    };
  },
};

/** 解消していない症状が、2 つ以上ある */
const multipleUnresolved: HighlightCard<CurrentInput> = {
  kind: "symptomMultipleUnresolved",
  group: "attention",
  recordTypes: ["symptom"],
  evaluate({ unresolved }, { today }) {
    if (unresolved.length < 2) {
      return null;
    }
    const isAllOngoing = unresolved.every(({ status }) => status === "ongoing");
    return {
      recordedAt: latestOf(unresolved.map(({ onsetAt }) => onsetAt)),
      text: `${isAllOngoing ? "継続中の" : "解消していない"}症状が${formatCount(unresolved.length, "件")}あります。`,
      chart: {
        type: "list",
        items: unresolved.slice(0, MAX_LISTED_SYMPTOMS).map((symptom) => ({
          label: symptom.name,
          valueText: describeState(symptom, today),
          isEmphasized: symptom.status === "ongoing",
        })),
      },
    };
  },
};

/** 同じ名前の症状を、この 1 年でくり返している */
const repeated: HighlightCard<CurrentInput> = {
  kind: "symptomRepeated",
  group: "attention",
  recordTypes: ["symptom"],
  evaluate({ symptoms }, { today }) {
    const recent = recentPeriod(today, REPEATED_SHOWN_DAYS);
    const [top] = [...Map.groupBy(symptoms, ({ name }) => name)]
      .map(([name, same]) => {
        const latest = same[same.length - 1];
        // 1 日に何度も記録しても、くり返したとはみなさない
        const days = distinctDays(same.map(({ onsetAt }) => onsetAt));
        const months = countByMonth(days, symptoms[0].onsetDay, today);
        return { name, latest, months, count: sumCounts(months) };
      })
      .filter(
        ({ latest, count }) =>
          count >= MIN_YEAR_COUNT && isInPeriod(latest.onsetAt, recent),
      )
      .sort(
        (a, b) =>
          b.count - a.count ||
          b.latest.onsetAt.getTime() - a.latest.onsetAt.getTime(),
      );
    if (!top) {
      return null;
    }
    const { name, latest, months, count } = top;
    return {
      recordedAt: latest.onsetAt,
      text: `「${name}」は、この1年で${formatCount(count, "回目")}です。`,
      chart: monthlyCountChart(months, ({ month }) =>
        isSameMonth(month, latest.onsetDay),
      ),
    };
  },
};

/** 症状のハイライトのうち、解消していない症状と、くり返している症状を伝えるもの */
export const SYMPTOM_CURRENT_HIGHLIGHTS = defineHighlightSet<CurrentInput>(
  (sources) => {
    const symptoms = toSymptoms(sources);
    return symptoms.length > 0
      ? { symptoms, unresolved: listUnresolved(symptoms) }
      : null;
  },
  [unresolved, multipleUnresolved, repeated],
);

/**
 * 解消していない症状。同じ名前のものは、画面で見分けられないため 1 つにまとめ、いちばん先に発症したもので表す。
 * 改善したと伝えて見落とさせないよう、継続中のものがあれば、そちらを使う
 */
function listUnresolved(
  symptoms: readonly SymptomWithHistory[],
): SymptomWithHistory[] {
  const byName = Map.groupBy(
    symptoms.filter(({ status }) => status !== "resolved"),
    ({ name }) => name,
  );
  const isOngoing = ({ status }: SymptomWithHistory) => status === "ongoing";
  return [...byName.values()]
    .map((same) => same.find(isOngoing) ?? same[0])
    .sort(
      (a, b) =>
        Number(isOngoing(b)) - Number(isOngoing(a)) ||
        compareLocalDate(a.startDay, b.startDay),
    );
}

function describeElapsed(
  { name, status, history }: SymptomWithHistory,
  elapsed: string,
): string {
  // 改善や解消をはさんで戻ったものは、「継続中のまま」とは言えない
  const isUnchanged =
    status === "ongoing" && history.every(({ origin }) => origin === "created");
  return isUnchanged
    ? `「${name}」が、継続中のまま${elapsed}たちました。`
    : `「${name}」が始まってから、${elapsed}たちました。いまは「${STATUS_LABEL[status]}」です。`;
}

/** 「12日」。改善した症状は「12日（改善）」 */
function describeState(
  { status, startDay }: SymptomWithHistory,
  today: LocalDate,
): string {
  const elapsedDays = diffDays(today, startDay);
  const elapsed =
    elapsedDays === 0 ? "きょうから" : formatCount(elapsedDays, "日");
  return status === "ongoing"
    ? elapsed
    : `${elapsed}（${STATUS_LABEL[status]}）`;
}
