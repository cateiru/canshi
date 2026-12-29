/** ハイライトのグラフの、すべての種類のすべての項目を読む、GraphQL の選択 */
export const ALL_CHART_FIELDS = `
  ... on HighlightComparisonChart {
    groups { title bars { label value valueText isEmphasized } }
    note
  }
  ... on HighlightColumnChart {
    columns { label value valueText isEmphasized }
    average
    note
  }
  ... on HighlightDayChart {
    days { date isMarked }
    startLabel
    endLabel
    markedLabel
  }
  ... on HighlightShareChart {
    segments { label value valueText isEmphasized }
  }
  ... on HighlightWeekdayChart { days { date isMarked } mark }
  ... on HighlightCountChart { filledCount outlinedCount note }
  ... on HighlightProgressChart { startLabel currentLabel endLabel progress }
  ... on HighlightTimeChart { times }
  ... on HighlightListChart { items { label valueText isEmphasized } }
  ... on HighlightRankingChart {
    items { label value valueText isEmphasized }
  }
  ... on HighlightLineChart {
    lines {
      title
      points { date value valueText }
      startLabel
      endLabel
      band { min max }
    }
  }
  ... on HighlightBcsChart { score previousScore note }
  ... on HighlightMemoChart { body caption }
`;
