import type { HighlightChartFieldsFragment } from "../highlights.generated";
import { BcsChart } from "./BcsChart";
import { ColumnChart } from "./ColumnChart";
import { ComparisonChart } from "./ComparisonChart";
import { CountChart } from "./CountChart";
import { DayChart } from "./DayChart";
import { LineChart } from "./LineChart";
import { ListChart } from "./ListChart";
import { MemoChart } from "./MemoChart";
import { ProgressChart } from "./ProgressChart";
import { RankingChart } from "./RankingChart";
import { ShareChart } from "./ShareChart";
import { TimeChart } from "./TimeChart";
import { WeekdayChart } from "./WeekdayChart";

/**
 * ハイライトのグラフ。種類ごとの部品に振り分ける。
 *
 * 図形は読み上げの対象から外し、文と値の文字だけで意味が通るようにする。値の付かない目盛り（曜日・時刻など）も外す
 */
export function HighlightChart({
  chart,
}: {
  chart: HighlightChartFieldsFragment;
}) {
  switch (chart.__typename) {
    case "HighlightComparisonChart":
      return <ComparisonChart {...chart} />;
    case "HighlightColumnChart":
      return <ColumnChart {...chart} />;
    case "HighlightDayChart":
      return <DayChart {...chart} />;
    case "HighlightShareChart":
      return <ShareChart {...chart} />;
    case "HighlightWeekdayChart":
      return <WeekdayChart {...chart} />;
    case "HighlightCountChart":
      return <CountChart {...chart} />;
    case "HighlightProgressChart":
      return <ProgressChart {...chart} />;
    case "HighlightTimeChart":
      return <TimeChart {...chart} />;
    case "HighlightListChart":
      return <ListChart {...chart} />;
    case "HighlightRankingChart":
      return <RankingChart {...chart} />;
    case "HighlightLineChart":
      return <LineChart {...chart} />;
    case "HighlightBcsChart":
      return <BcsChart {...chart} />;
    case "HighlightMemoChart":
      return <MemoChart {...chart} />;
    default:
      // 開いたままの古い画面が、後から増えた種類を受け取ったときは、カードの文だけを出す
      return null;
  }
}
