import { isVomitVisitReason } from "@/domain/hospital-visits/vomitVisit";
import {
  addDays,
  diffDays,
  getNaiveLocalDateParts,
} from "@/domain/notifications/rules/localDate";
import { isInPeriod } from "../../calculations";
import { defineHighlightSet, type HighlightCard } from "../../definition";
import { formatCount } from "../../labels";
import type { HighlightHospitalVisit } from "../../sources";

/** 通院の前と後の、嘔吐を数える日数 */
const COMPARED_DAYS = 14;
/** 嘔吐がないと伝えるのに要る、通院からの日数 */
const MIN_ELAPSED_DAYS = 7;
/** 通院した日から、伝える日数 */
const SHOWN_DAYS = 30;

type HospitalVisitVomitInput = {
  /** 症状や嘔吐が理由の通院。新しい順 */
  visits: readonly HighlightHospitalVisit[];
  /** 嘔吐の日時。古い順で、1 つ以上ある */
  vomitAts: readonly Date[];
};

/** 通院の前にあった嘔吐が、通院のあとは 1 回もない */
const vomitFree: HighlightCard<HospitalVisitVomitInput> = {
  kind: "hospitalVisitVomitFree",
  group: "difference",
  recordTypes: ["hospitalVisit", "vomit"],
  evaluate({ visits, vomitAts }, { today }) {
    const latestVomitAt = vomitAts[vomitAts.length - 1];
    for (const { visitedAt } of visits) {
      const visitDay = getNaiveLocalDateParts(visitedAt);
      const elapsedDays = diffDays(today, visitDay);
      if (
        elapsedDays < MIN_ELAPSED_DAYS ||
        elapsedDays >= SHOWN_DAYS ||
        latestVomitAt > visitedAt
      ) {
        continue;
      }
      // いちばん新しい嘔吐も通院より前なので、通院した日の嘔吐は、どれも通院の前のもの
      const period = { from: addDays(visitDay, -COMPARED_DAYS), to: visitDay };
      const count = vomitAts.filter((at) => isInPeriod(at, period)).length;
      if (count > 0) {
        return {
          recordedAt: visitedAt,
          hides: [{ kind: "vomitElapsed" }, { kind: "vomitCountDecreased" }],
          text: "通院のあと、嘔吐の記録はありません。",
          chart: {
            type: "list",
            items: [
              {
                label: `通院の前の${formatCount(COMPARED_DAYS, "日")}`,
                valueText: formatCount(count, "回"),
                isEmphasized: false,
              },
              {
                label: `通院のあとの${formatCount(Math.min(elapsedDays, COMPARED_DAYS), "日")}`,
                valueText: formatCount(0, "回"),
                isEmphasized: true,
              },
            ],
          },
        };
      }
    }
    return null;
  },
};

/** 通院と嘔吐をまたぐハイライト */
export const HOSPITAL_VISIT_VOMIT_HIGHLIGHTS =
  defineHighlightSet<HospitalVisitVomitInput>(
    ({ hospitalVisits, vomitRecords }) =>
      vomitRecords.length > 0
        ? {
            visits: hospitalVisits
              .filter(
                ({ symptomType, reason }) =>
                  symptomType !== null || isVomitVisitReason(reason),
              )
              .toReversed(),
            vomitAts: vomitRecords.map(({ occurredAt }) => occurredAt),
          }
        : null,
    [vomitFree],
  );
