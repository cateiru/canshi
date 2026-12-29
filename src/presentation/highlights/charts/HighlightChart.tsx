import type { HighlightChartFieldsFragment } from "../highlights.generated";
import { BcsChart } from "./BcsChart";
import { ComparisonChart } from "./ComparisonChart";
import { CountChart } from "./CountChart";
import { ListChart } from "./ListChart";
import { MemoChart } from "./MemoChart";
import { RankingChart } from "./RankingChart";
import { ShareChart } from "./ShareChart";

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
    case "HighlightShareChart":
      return <ShareChart {...chart} />;
    case "HighlightRankingChart":
      return <RankingChart {...chart} />;
    case "HighlightListChart":
      return <ListChart {...chart} />;
    case "HighlightCountChart":
      return <CountChart {...chart} />;
    case "HighlightBcsChart":
      return <BcsChart {...chart} />;
    case "HighlightMemoChart":
      return <MemoChart {...chart} />;
    default:
      // 開いたままの古い画面が、後から増えた種類を受け取ったときは、カードの文だけを出す
      return null;
  }
}
