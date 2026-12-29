import {
  BcsChart,
  ColumnChart,
  ComparisonChart,
  CountChart,
  DayChart,
  LineChart,
  ListChart,
  MemoChart,
  ProgressChart,
  RankingChart,
  ShareChart,
  TimeChart,
  WeekdayChart,
} from "@canshi/shared/ui/HighlightCard";
import { fromGraphqlEnum } from "@/presentation/graphql/enumValues";
import type { HighlightChartFieldsFragment } from "./highlights.generated";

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
      return <WeekdayChart {...chart} mark={fromGraphqlEnum(chart.mark)} />;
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
      // 開いたままの古い画面が、後から増えた種類を受け取ったときは、カードの文だけを出す。
      // 種類を足したのにここへ書き忘れたときは、型のエラーになる
      chart satisfies never;
      return null;
  }
}
