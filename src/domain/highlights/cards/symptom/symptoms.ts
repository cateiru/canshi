import type { SymptomStatus } from "@/db/schema";
import {
  compareLocalDate,
  diffDays,
  getNaiveLocalDateParts,
  type LocalDate,
  localDateKey,
  localDateToUtcMidnight,
} from "@/domain/notifications/rules/localDate";
import { daysInPeriod, markDays, recentPeriod } from "../../calculations";
import type { HighlightDayChart } from "../../charts";
import { formatMonthDay, formatMonthDayRange } from "../../labels";
import type {
  HighlightSources,
  HighlightSymptomStatusChange,
} from "../../sources";

/** 帯に並べる日数。これより前からの症状では、発症した日から並べる */
const CHART_DAYS = 30;
/** 帯に並べる日数の上限。これより長いと、細くて日数を読み取れず、月と日だけでは年もわからない */
const MAX_CHART_DAYS = 365;

/** 1 つの状態が始まった日 */
export type SymptomStatusEntry = {
  status: SymptomStatus;
  /** 始まった日。作成したときからの「継続中」は、発症した日からとみなす */
  day: LocalDate;
  /** その状態にした日時 */
  changedAt: Date;
  /**
   * - `created`：作成したときの状態。作成した日のうちに直したものも含む
   * - `changed`：この日に、ほかの状態から変わった
   * - `unknown`：状態を残し始める前からある症状で、この日に何度も変えている。前の状態がわからず、変わったとは言えない
   */
  origin: "created" | "changed" | "unknown";
};

export type SymptomWithHistory = {
  id: string;
  /** 前後の空白を除いた名前。同じ文字なら、同じ症状とみなす */
  name: string;
  status: SymptomStatus;
  onsetAt: Date;
  onsetDay: LocalDate;
  /** 日数を数え始める日。発症した日か、いったん解消してからまた始まった日 */
  startDay: LocalDate;
  /**
   * `startDay` が確かか。残し始める前からある症状が「継続中」に変わったときは、その前に解消していたかもしれないため false
   */
  isStartKnown: boolean;
  /** 状態の移り変わり。古い順。残し始める前からあり、その後に変わっていない症状では空 */
  history: readonly SymptomStatusEntry[];
  /** 最後に状態を変えた日時。`history` でまとめた変化も含む */
  lastChangedAt: Date | null;
};

/** 症状に、状態の移り変わりを添える。発症の古い順 */
export function toSymptoms({
  symptoms,
  symptomStatusChanges,
}: HighlightSources): SymptomWithHistory[] {
  const changesBySymptom = Map.groupBy(
    symptomStatusChanges,
    ({ symptomId }) => symptomId,
  );
  return symptoms.map(({ id, symptomType, onsetAt, status }) => {
    const changes = changesBySymptom.get(id) ?? [];
    const onsetDay = getNaiveLocalDateParts(onsetAt);
    const history = toHistory(changes, onsetDay);
    return {
      id,
      name: symptomType.trim(),
      status,
      onsetAt,
      onsetDay,
      ...findStart(history, onsetDay),
      history,
      lastChangedAt: changes.at(-1)?.changedAt ?? null,
    };
  });
}

/**
 * 状態の変化を、日ごとの最後の状態にまとめる。前の日と同じ状態に戻ったものは含めない。
 * 押しまちがいをすぐに直したものや、入力の途中の状態を、症状の変化として伝えないため
 */
function toHistory(
  changes: readonly HighlightSymptomStatusChange[],
  onsetDay: LocalDate,
): SymptomStatusEntry[] {
  const changesByDay = Map.groupBy(changes, ({ changedAt }) =>
    localDateKey(getNaiveLocalDateParts(changedAt)),
  );
  return [...changesByDay.values()]
    .map((ofDay, index): SymptomStatusEntry => {
      const { status, changedAt } = ofDay[ofDay.length - 1];
      const day = getNaiveLocalDateParts(changedAt);
      if (ofDay[0].isInitial) {
        const isSinceOnset =
          status === "ongoing" && compareLocalDate(onsetDay, day) < 0;
        return {
          status,
          changedAt,
          day: isSinceOnset ? onsetDay : day,
          origin: "created",
        };
      }
      const isKnown = index > 0 || ofDay.length === 1;
      return {
        status,
        changedAt,
        day,
        origin: isKnown ? "changed" : "unknown",
      };
    })
    .filter(
      ({ status }, index, entries) => status !== entries[index - 1]?.status,
    );
}

function findStart(
  history: readonly SymptomStatusEntry[],
  onsetDay: LocalDate,
): Pick<SymptomWithHistory, "startDay" | "isStartKnown"> {
  const lastResolved = history
    .slice(0, -1)
    .findLastIndex(({ status }) => status === "resolved");
  if (lastResolved !== -1) {
    return { startDay: history[lastResolved + 1].day, isStartKnown: true };
  }
  const first = history.at(0);
  const isMaybeRestarted =
    first?.origin === "unknown" ||
    (first?.origin === "changed" && first.status === "ongoing");
  return { startDay: onsetDay, isStartKnown: !isMaybeRestarted };
}

/**
 * `from` から `to` まで続いた症状の、日ごとの帯。まだ解消していなければ `to` に null を渡す。
 * 1 年より前からの症状では null
 */
export function symptomDayChart(
  from: LocalDate,
  to: LocalDate | null,
  today: LocalDate,
): HighlightDayChart | null {
  if (diffDays(today, from) >= MAX_CHART_DAYS) {
    return null;
  }
  const recent = recentPeriod(today, CHART_DAYS);
  const start = compareLocalDate(from, recent.from) < 0 ? from : recent.from;
  return {
    type: "day",
    days: markDays(
      { from: start, to: today },
      daysInPeriod({ from, to: to ?? today }).map(localDateToUtcMidnight),
    ),
    startLabel: formatMonthDay(start),
    endLabel: "きょう",
    markedLabel: to
      ? formatMonthDayRange(from, to)
      : `${formatMonthDay(from)}から`,
  };
}
