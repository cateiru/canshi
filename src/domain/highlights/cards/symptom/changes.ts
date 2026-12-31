import {
  diffDays,
  getNaiveLocalDateParts,
  type LocalDate,
} from "@/domain/notifications/rules/localDate";
import { STATUS_LABEL } from "@/domain/symptoms/labels";
import { defineHighlightSet, type HighlightCard } from "../../definition";
import { formatCount, formatMonthDay } from "../../labels";
import {
  type SymptomStatusEntry,
  type SymptomWithHistory,
  symptomDayChart,
  toSymptoms,
} from "./symptoms";

/** 状態が変わったことを伝える日数 */
const CHANGED_SHOWN_DAYS = 7;
/** 解消までの日数を伝える日数 */
const RESOLVED_SHOWN_DAYS = 14;
/** 症状のない日が続いていると伝えるのに要る日数 */
const MIN_FREE_DAYS = 30;

const DAYS_PER_YEAR = 365;

/** 状態が変わった症状 */
type ChangedSymptom = {
  symptom: SymptomWithHistory;
  /** いちばん新しい変化 */
  current: SymptomStatusEntry;
  /** 変わる前の状態。残し始める前からある症状で、わからなければ null */
  previous: SymptomStatusEntry | null;
};

type ChangeInput = {
  /** すべての症状。1 つ以上ある */
  symptoms: readonly SymptomWithHistory[];
  /** 状態が変わった症状。変わったのが新しい順 */
  changed: readonly ChangedSymptom[];
  /** 解消までの日数を伝える症状。なければ null */
  resolved: (ChangedSymptom & { days: number }) | null;
};

/** 状態が変わった。解消までの日数を伝える症状は除く */
const statusChanged: HighlightCard<ChangeInput> = {
  kind: "symptomStatusChanged",
  group: "difference",
  recordTypes: ["symptom"],
  evaluate({ changed, resolved }, { today }) {
    const latest = changed.find(({ symptom }) => symptom !== resolved?.symptom);
    if (!latest || diffDays(today, latest.current.day) >= CHANGED_SHOWN_DAYS) {
      return null;
    }
    const { symptom, current, previous } = latest;
    return {
      recordedAt: current.changedAt,
      topic: symptom.name,
      text: `「${symptom.name}」が、「${STATUS_LABEL[current.status]}」になりました。`,
      chart: {
        type: "list",
        items: [
          ...(previous ? [statusItem(previous, today, false)] : []),
          statusItem(current, today, true),
        ],
      },
    };
  },
};

/** 何日で解消したか */
const resolvedInDays: HighlightCard<ChangeInput> = {
  kind: "symptomResolved",
  group: "difference",
  recordTypes: ["symptom"],
  evaluate({ resolved }, { today }) {
    if (!resolved) {
      return null;
    }
    const { symptom, current, days } = resolved;
    return {
      recordedAt: current.changedAt,
      topic: symptom.name,
      text: `「${symptom.name}」は、${formatCount(days, "日")}で解消しました。`,
      chart: symptomDayChart(symptom.startDay, current.day, today),
    };
  },
};

/** すべての症状が解消してから、しばらくたっている */
const symptomFree: HighlightCard<ChangeInput> = {
  kind: "symptomFree",
  group: "habit",
  recordTypes: ["symptom"],
  evaluate({ symptoms }, { today }) {
    if (symptoms.some(({ status }) => status !== "resolved")) {
      return null;
    }
    // 状態の変化がない症状は、残し始める前に解消しているため、どの変化よりも前のものとわかる
    const [latest] = symptoms
      .flatMap(({ history, lastChangedAt }) =>
        lastChangedAt ? { lastChangedAt, current: history.at(-1) } : [],
      )
      .sort((a, b) => b.lastChangedAt.getTime() - a.lastChangedAt.getTime());
    // 解消した後に書いた記録では、いつ解消したかがわからない
    if (latest?.current?.origin !== "changed") {
      return null;
    }
    const days = diffDays(today, getNaiveLocalDateParts(latest.lastChangedAt));
    if (days < MIN_FREE_DAYS) {
      return null;
    }
    return {
      recordedAt: latest.lastChangedAt,
      text: `最後の症状が解消してから、${formatCount(days, "日")}たちました。`,
      chart: null,
    };
  },
};

/** 症状のハイライトのうち、状態の変化から決めるもの */
export const SYMPTOM_CHANGE_HIGHLIGHTS = defineHighlightSet<ChangeInput>(
  (sources, { today }) => {
    const symptoms = toSymptoms(sources);
    if (symptoms.length === 0) {
      return null;
    }
    const changed = symptoms
      .flatMap((symptom): ChangedSymptom[] => {
        const current = symptom.history.at(-1);
        return current?.origin === "changed"
          ? [{ symptom, current, previous: symptom.history.at(-2) ?? null }]
          : [];
      })
      .sort(
        (a, b) => b.current.changedAt.getTime() - a.current.changedAt.getTime(),
      );
    return { symptoms, changed, resolved: findResolved(changed, today) };
  },
  [statusChanged, resolvedInDays, symptomFree],
);

/** 最近解消した症状のうち、解消までの日数がわかる、いちばん新しいもの */
function findResolved(
  changed: readonly ChangedSymptom[],
  today: LocalDate,
): ChangeInput["resolved"] {
  for (const item of changed) {
    const { startDay, isStartKnown } = item.symptom;
    const { status, day } = item.current;
    const days = diffDays(day, startDay);
    if (
      status === "resolved" &&
      diffDays(today, day) < RESOLVED_SHOWN_DAYS &&
      isStartKnown &&
      days >= 1
    ) {
      return { ...item, days };
    }
  }
  return null;
}

function statusItem(
  { day, status }: SymptomStatusEntry,
  today: LocalDate,
  isEmphasized: boolean,
) {
  const date = formatMonthDay(day);
  return {
    // 何年も続いた症状が、ことし始まったように見えないようにする
    label:
      diffDays(today, day) >= DAYS_PER_YEAR ? `${day.year}年${date}` : date,
    valueText: STATUS_LABEL[status],
    isEmphasized,
  };
}
