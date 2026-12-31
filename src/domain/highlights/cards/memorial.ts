import {
  diffDays,
  type LocalDate,
  localDateToUtcMidnight,
  parseDateOnly,
} from "@/domain/notifications/rules/localDate";
import { defineHighlightSet, type HighlightCard } from "../definition";
import { formatCount } from "../labels";

type MemorialInput = {
  memorialDay: LocalDate;
  /** お迎えした日から、メモリーへ移した日までの日数 */
  daysTogether: number;
};

/** いっしょにいた日数 */
const daysTogether: HighlightCard<MemorialInput> = {
  kind: "memorialDaysTogether",
  group: "milestone",
  recordTypes: ["memorial"],
  isShownForMemorial: true,
  evaluate({ memorialDay, daysTogether }) {
    return {
      recordedAt: localDateToUtcMidnight(memorialDay),
      text: `いっしょにいた日は、${formatCount(daysTogether, "日")}です。`,
      chart: null,
    };
  },
};

/** メモリーのハイライト。お迎えした日がわからなければ、日数を数えられないため出さない */
export const MEMORIAL_HIGHLIGHTS = defineHighlightSet<MemorialInput>(
  (_sources, { cat }) => {
    if (!cat.memorialDate || !cat.adoptedAt) {
      return null;
    }
    const memorialDay = parseDateOnly(cat.memorialDate);
    // 「お迎えから、きょうで6日です」と同じ数え方にそろえる
    const daysTogether = diffDays(memorialDay, parseDateOnly(cat.adoptedAt));
    return daysTogether > 0 ? { memorialDay, daysTogether } : null;
  },
  [daysTogether],
);
