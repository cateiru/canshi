import {
  diffDays,
  getNaiveLocalDateParts,
  type LocalDate,
  localDateKey,
  parseDateOnly,
} from "@/domain/notifications/rules/localDate";
import { STATUS_LABEL } from "@/domain/symptoms/labels";
import { defineHighlightSet, type HighlightCard } from "../../definition";
import { formatCount, quoteNames } from "../../labels";
import type { HighlightMedication } from "../../sources";
import { type SymptomStatusEntry, toSymptoms } from "../symptom/symptoms";

/** 症状がよくなったことを伝える日数。症状だけのカードと同じ */
const SHOWN_DAYS = 7;

/** 薬をあげているあいだによくなった症状 */
type ImprovedSymptom = {
  name: string;
  /** よくなった後の状態 */
  current: SymptomStatusEntry;
  /** 始めた日の同じ薬。1 つ以上ある */
  medications: readonly HighlightMedication[];
  medicationStartDay: LocalDate;
};

type MedicationSymptomInput = {
  /** よくなったのが新しい順 */
  improved: readonly ImprovedSymptom[];
};

/** 薬を始めてから、ひもづく症状がよくなった */
const symptomImproved: HighlightCard<MedicationSymptomInput> = {
  kind: "medicationSymptomImproved",
  group: "difference",
  recordTypes: ["medicationDose", "symptom"],
  evaluate({ improved }, { today }) {
    const [latest] = improved;
    if (!latest || diffDays(today, latest.current.day) >= SHOWN_DAYS) {
      return null;
    }
    const { name, current, medications, medicationStartDay } = latest;
    const status = STATUS_LABEL[current.status];
    const elapsedDays = diffDays(current.day, medicationStartDay);
    return {
      recordedAt: current.changedAt,
      hides: [
        { kind: "symptomStatusChanged", topic: name },
        { kind: "symptomResolved", topic: name },
      ],
      // 始めた日を 1 日目と数える
      text: `${quoteNames(medications)}を始めて${formatCount(elapsedDays + 1, "日目")}に、「${name}」が「${status}」になりました。`,
      chart: {
        type: "progress",
        startLabel: "開始",
        currentLabel: status,
        endLabel: "きょう",
        progress: elapsedDays / diffDays(today, medicationStartDay),
      },
    };
  },
};

/** 服薬と症状をまたぐハイライト */
export const MEDICATION_SYMPTOM_HIGHLIGHTS =
  defineHighlightSet<MedicationSymptomInput>(
    (sources) => {
      const medicationsBySymptom = Map.groupBy(
        sources.medications,
        ({ symptomId }) => symptomId,
      );
      return {
        improved: toSymptoms(sources)
          .flatMap(({ id, name, history }): ImprovedSymptom[] => {
            const current = history.at(-1);
            if (!current || !isImproved(current, history.at(-2))) {
              return [];
            }
            const medications = findLatestMedications(
              medicationsBySymptom.get(id) ?? [],
              current.day,
            );
            return medications.length > 0
              ? [
                  {
                    name,
                    current,
                    medications,
                    medicationStartDay: parseDateOnly(medications[0].startDate),
                  },
                ]
              : [];
          })
          .sort(
            (a, b) =>
              b.current.changedAt.getTime() - a.current.changedAt.getTime(),
          ),
      };
    },
    [symptomImproved],
  );

/** よくなる向きに変わったか。「継続中」に戻ったときと、解消した症状がまた始まって「改善」になったときは含まない */
function isImproved(
  current: SymptomStatusEntry,
  previous: SymptomStatusEntry | undefined,
): boolean {
  return (
    current.origin === "changed" &&
    current.status !== "ongoing" &&
    previous?.status !== "resolved"
  );
}

/**
 * `day` より前に始め、`day` にもあげていた薬のうち、いちばん後に始めたもの。同じ日に始めたものは、すべて返す。
 * `day` に始めた薬は、よくなる前と後のどちらに始めたかがわからないため除く
 */
function findLatestMedications(
  medications: readonly HighlightMedication[],
  day: LocalDate,
): HighlightMedication[] {
  const date = localDateKey(day);
  const taken = medications.filter(
    ({ startDate, endDate, archivedAt }) =>
      startDate < date &&
      (endDate === null || date <= endDate) &&
      (archivedAt === null ||
        date <= localDateKey(getNaiveLocalDateParts(archivedAt))),
  );
  const latestStartDate = taken
    .map(({ startDate }) => startDate)
    .toSorted()
    .at(-1);
  return taken.filter(({ startDate }) => startDate === latestStartDate);
}
