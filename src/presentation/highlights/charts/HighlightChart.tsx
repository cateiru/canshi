import type { HighlightChartFieldsFragment } from "../highlights.generated";
import { ComparisonChart } from "./ComparisonChart";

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
    default:
      // 開いたままの古い画面が、後から増えた種類を受け取ったときは、カードの文だけを出す
      return null;
  }
}
