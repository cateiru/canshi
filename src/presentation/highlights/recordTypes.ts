import { CalendarFeedIcon, HouseholdIcon } from "@canshi/shared/ui/RecordIcons";
import type { IconType } from "react-icons";
import type { HighlightRecordType } from "@/domain/highlights/highlight";
import {
  TIMELINE_TYPE_ICON,
  TIMELINE_TYPE_LABEL,
} from "@/domain/timeline/labels";
import { RECORD_NAV_ITEMS } from "@/presentation/cats/recordNav";

/** カードの見出しに出す、もとになる記録の名前 */
export const HIGHLIGHT_RECORD_TYPE_LABEL: Record<HighlightRecordType, string> =
  {
    ...TIMELINE_TYPE_LABEL,
    adoption: "お迎え",
    recordStreak: "記録の続き",
    recordCount: "記録の数",
    family: "家族の記録",
  };

export const HIGHLIGHT_RECORD_TYPE_ICON = {
  ...TIMELINE_TYPE_ICON,
  recordStreak: CalendarFeedIcon,
  recordCount: CalendarFeedIcon,
  family: HouseholdIcon,
} satisfies Record<HighlightRecordType, IconType>;

/** その記録の一覧の URL。誕生日・記録の数のように、一覧のページがないものは null */
export function highlightRecordHref(
  recordType: HighlightRecordType,
  catId: string,
): string | null {
  const item = RECORD_NAV_ITEMS.find((item) => item.recordType === recordType);
  return item ? item.href(catId) : null;
}
