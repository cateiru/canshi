import { composeStories } from "@storybook/react-vite";
import type { ComponentType } from "react";
import * as BcsChart from "./BcsChart.stories";
import * as ColumnChart from "./ColumnChart.stories";
import * as ComparisonChart from "./ComparisonChart.stories";
import * as CountChart from "./CountChart.stories";
import * as DayChart from "./DayChart.stories";
import * as LineChart from "./LineChart.stories";
import * as ListChart from "./ListChart.stories";
import * as MemoChart from "./MemoChart.stories";
import * as ProgressChart from "./ProgressChart.stories";
import * as RankingChart from "./RankingChart.stories";
import * as ShareChart from "./ShareChart.stories";
import * as TimeChart from "./TimeChart.stories";
import * as WeekdayChart from "./WeekdayChart.stories";

type ChartStories = {
  chart: string;
  stories: Record<string, ComponentType>;
};

/** すべてのグラフのストーリー。グラフを足したら、ここにも足す（1 ページに並べたストーリーと、読み上げのテストに使う） */
export const CHART_STORIES: ChartStories[] = [
  { chart: "ComparisonChart", stories: composeStories(ComparisonChart) },
  { chart: "ColumnChart", stories: composeStories(ColumnChart) },
  { chart: "DayChart", stories: composeStories(DayChart) },
  { chart: "ShareChart", stories: composeStories(ShareChart) },
  { chart: "WeekdayChart", stories: composeStories(WeekdayChart) },
  { chart: "CountChart", stories: composeStories(CountChart) },
  { chart: "ProgressChart", stories: composeStories(ProgressChart) },
  { chart: "TimeChart", stories: composeStories(TimeChart) },
  { chart: "ListChart", stories: composeStories(ListChart) },
  { chart: "RankingChart", stories: composeStories(RankingChart) },
  { chart: "LineChart", stories: composeStories(LineChart) },
  { chart: "BcsChart", stories: composeStories(BcsChart) },
  { chart: "MemoChart", stories: composeStories(MemoChart) },
];
