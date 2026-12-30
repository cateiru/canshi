import { defineHighlightSet, type HighlightCard } from "../../definition";
import { usualTimeContent } from "../../usualTimes";

/** うんちの多い時間帯。記録の日時（古い順）から決める */
const usualTime: HighlightCard<readonly Date[]> = {
  kind: "poopUsualTime",
  group: "habit",
  recordTypes: ["poop"],
  evaluate: (ats, { today }) =>
    usualTimeContent(ats, today, { days: 14, minRecords: 7 }),
};

/** うんちのハイライトのうち、時刻から決めるもの */
export const POOP_TIME_HIGHLIGHTS = defineHighlightSet<readonly Date[]>(
  ({ poopRecords }) => poopRecords.map(({ occurredAt }) => occurredAt),
  [usualTime],
);
