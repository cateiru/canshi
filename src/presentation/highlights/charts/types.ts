import type { HighlightChartFieldsFragment } from "../highlights.generated";

/** グラフの種類の名前（`Comparison` など）から、GraphQL で読んだ値の型を選ぶ */
export type ChartOf<Name extends string> = Extract<
  HighlightChartFieldsFragment,
  { __typename: `Highlight${Name}Chart` }
>;
