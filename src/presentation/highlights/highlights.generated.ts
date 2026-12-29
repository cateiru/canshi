import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
/** ハイライトのまとまり。ATTENTION=気にしておきたいこと、DIFFERENCE=いつもとの違い、HABIT=習慣と傾向、MILESTONE=節目と予定 */
export type HighlightGroup =
  | 'ATTENTION'
  | 'DIFFERENCE'
  | 'HABIT'
  | 'MILESTONE';

/** ハイライトのもとになる記録の種類。タイムラインの種別（TimelineEntryType）のほかに、RECORD_STREAK=記録の続き、RECORD_COUNT=記録の数、FAMILY=家族の記録がある */
export type HighlightRecordType =
  | 'ADOPTION'
  | 'BIRTHDAY'
  | 'BRUSHING'
  | 'CLEANING'
  | 'EXPENSE'
  | 'FAMILY'
  | 'FEEDING'
  | 'HOSPITAL_VISIT'
  | 'MEDICATION_DOSE'
  | 'MEMO'
  | 'MEMORIAL'
  | 'POOP'
  | 'RECORD_COUNT'
  | 'RECORD_STREAK'
  | 'SHAMPOO'
  | 'SYMPTOM'
  | 'VOMIT'
  | 'WATER'
  | 'WEIGHT';

/** 印のある日の丸の描き方。FILL=塗るだけ、CHECK=塗りの中にチェック、CROSS=塗りの中にバツ */
export type HighlightWeekdayMark =
  | 'CHECK'
  | 'CROSS'
  | 'FILL';

export type CatHighlightsQueryVariables = Exact<{
  catId: string;
  first: number;
}>;


export type CatHighlightsQuery = { cat: { id: string, highlights: Array<{ kind: string, group: HighlightGroup, recordTypes: Array<HighlightRecordType>, text: string, chart:
        | { __typename: 'HighlightBcsChart', score: number, previousScore: number | null, note: string | null }
        | { __typename: 'HighlightColumnChart', average: number | null, note: string | null, columns: Array<{ label: string, value: number | null, valueText: string | null, isEmphasized: boolean }> }
        | { __typename: 'HighlightComparisonChart', note: string | null, groups: Array<{ title: string | null, bars: Array<{ label: string, value: number, valueText: string, isEmphasized: boolean }> }> }
        | { __typename: 'HighlightCountChart', filledCount: number, outlinedCount: number, note: string | null }
        | { __typename: 'HighlightDayChart', startLabel: string, endLabel: string, markedLabel: string | null, days: Array<{ date: string, isMarked: boolean }> }
        | { __typename: 'HighlightLineChart', lines: Array<{ title: string | null, startLabel: string | null, endLabel: string | null, points: Array<{ date: string, value: number, valueText: string }>, band: { min: number, max: number } | null }> }
        | { __typename: 'HighlightListChart', items: Array<{ label: string, valueText: string, isEmphasized: boolean }> }
        | { __typename: 'HighlightMemoChart', body: string, caption: string }
        | { __typename: 'HighlightProgressChart', startLabel: string, currentLabel: string, endLabel: string, progress: number }
        | { __typename: 'HighlightRankingChart', items: Array<{ label: string, value: number, valueText: string, isEmphasized: boolean }> }
        | { __typename: 'HighlightShareChart', segments: Array<{ label: string, value: number, valueText: string, isEmphasized: boolean }> }
        | { __typename: 'HighlightTimeChart', times: Array<string> }
        | { __typename: 'HighlightWeekdayChart', mark: HighlightWeekdayMark, days: Array<{ date: string, isMarked: boolean }> }
       | null }> | null } | null };

export type HighlightsPageQueryVariables = Exact<{
  catId: string;
}>;


export type HighlightsPageQuery = { cat: { id: string, name: string, highlights: Array<{ kind: string, group: HighlightGroup, recordTypes: Array<HighlightRecordType>, text: string, chart:
        | { __typename: 'HighlightBcsChart', score: number, previousScore: number | null, note: string | null }
        | { __typename: 'HighlightColumnChart', average: number | null, note: string | null, columns: Array<{ label: string, value: number | null, valueText: string | null, isEmphasized: boolean }> }
        | { __typename: 'HighlightComparisonChart', note: string | null, groups: Array<{ title: string | null, bars: Array<{ label: string, value: number, valueText: string, isEmphasized: boolean }> }> }
        | { __typename: 'HighlightCountChart', filledCount: number, outlinedCount: number, note: string | null }
        | { __typename: 'HighlightDayChart', startLabel: string, endLabel: string, markedLabel: string | null, days: Array<{ date: string, isMarked: boolean }> }
        | { __typename: 'HighlightLineChart', lines: Array<{ title: string | null, startLabel: string | null, endLabel: string | null, points: Array<{ date: string, value: number, valueText: string }>, band: { min: number, max: number } | null }> }
        | { __typename: 'HighlightListChart', items: Array<{ label: string, valueText: string, isEmphasized: boolean }> }
        | { __typename: 'HighlightMemoChart', body: string, caption: string }
        | { __typename: 'HighlightProgressChart', startLabel: string, currentLabel: string, endLabel: string, progress: number }
        | { __typename: 'HighlightRankingChart', items: Array<{ label: string, value: number, valueText: string, isEmphasized: boolean }> }
        | { __typename: 'HighlightShareChart', segments: Array<{ label: string, value: number, valueText: string, isEmphasized: boolean }> }
        | { __typename: 'HighlightTimeChart', times: Array<string> }
        | { __typename: 'HighlightWeekdayChart', mark: HighlightWeekdayMark, days: Array<{ date: string, isMarked: boolean }> }
       | null }> | null } | null };

export type HighlightCardFieldsFragment = { kind: string, group: HighlightGroup, recordTypes: Array<HighlightRecordType>, text: string, chart:
    | { __typename: 'HighlightBcsChart', score: number, previousScore: number | null, note: string | null }
    | { __typename: 'HighlightColumnChart', average: number | null, note: string | null, columns: Array<{ label: string, value: number | null, valueText: string | null, isEmphasized: boolean }> }
    | { __typename: 'HighlightComparisonChart', note: string | null, groups: Array<{ title: string | null, bars: Array<{ label: string, value: number, valueText: string, isEmphasized: boolean }> }> }
    | { __typename: 'HighlightCountChart', filledCount: number, outlinedCount: number, note: string | null }
    | { __typename: 'HighlightDayChart', startLabel: string, endLabel: string, markedLabel: string | null, days: Array<{ date: string, isMarked: boolean }> }
    | { __typename: 'HighlightLineChart', lines: Array<{ title: string | null, startLabel: string | null, endLabel: string | null, points: Array<{ date: string, value: number, valueText: string }>, band: { min: number, max: number } | null }> }
    | { __typename: 'HighlightListChart', items: Array<{ label: string, valueText: string, isEmphasized: boolean }> }
    | { __typename: 'HighlightMemoChart', body: string, caption: string }
    | { __typename: 'HighlightProgressChart', startLabel: string, currentLabel: string, endLabel: string, progress: number }
    | { __typename: 'HighlightRankingChart', items: Array<{ label: string, value: number, valueText: string, isEmphasized: boolean }> }
    | { __typename: 'HighlightShareChart', segments: Array<{ label: string, value: number, valueText: string, isEmphasized: boolean }> }
    | { __typename: 'HighlightTimeChart', times: Array<string> }
    | { __typename: 'HighlightWeekdayChart', mark: HighlightWeekdayMark, days: Array<{ date: string, isMarked: boolean }> }
   | null };

export type HighlightChartFields_HighlightBcsChart_Fragment = { __typename: 'HighlightBcsChart', score: number, previousScore: number | null, note: string | null };

export type HighlightChartFields_HighlightColumnChart_Fragment = { __typename: 'HighlightColumnChart', average: number | null, note: string | null, columns: Array<{ label: string, value: number | null, valueText: string | null, isEmphasized: boolean }> };

export type HighlightChartFields_HighlightComparisonChart_Fragment = { __typename: 'HighlightComparisonChart', note: string | null, groups: Array<{ title: string | null, bars: Array<{ label: string, value: number, valueText: string, isEmphasized: boolean }> }> };

export type HighlightChartFields_HighlightCountChart_Fragment = { __typename: 'HighlightCountChart', filledCount: number, outlinedCount: number, note: string | null };

export type HighlightChartFields_HighlightDayChart_Fragment = { __typename: 'HighlightDayChart', startLabel: string, endLabel: string, markedLabel: string | null, days: Array<{ date: string, isMarked: boolean }> };

export type HighlightChartFields_HighlightLineChart_Fragment = { __typename: 'HighlightLineChart', lines: Array<{ title: string | null, startLabel: string | null, endLabel: string | null, points: Array<{ date: string, value: number, valueText: string }>, band: { min: number, max: number } | null }> };

export type HighlightChartFields_HighlightListChart_Fragment = { __typename: 'HighlightListChart', items: Array<{ label: string, valueText: string, isEmphasized: boolean }> };

export type HighlightChartFields_HighlightMemoChart_Fragment = { __typename: 'HighlightMemoChart', body: string, caption: string };

export type HighlightChartFields_HighlightProgressChart_Fragment = { __typename: 'HighlightProgressChart', startLabel: string, currentLabel: string, endLabel: string, progress: number };

export type HighlightChartFields_HighlightRankingChart_Fragment = { __typename: 'HighlightRankingChart', items: Array<{ label: string, value: number, valueText: string, isEmphasized: boolean }> };

export type HighlightChartFields_HighlightShareChart_Fragment = { __typename: 'HighlightShareChart', segments: Array<{ label: string, value: number, valueText: string, isEmphasized: boolean }> };

export type HighlightChartFields_HighlightTimeChart_Fragment = { __typename: 'HighlightTimeChart', times: Array<string> };

export type HighlightChartFields_HighlightWeekdayChart_Fragment = { __typename: 'HighlightWeekdayChart', mark: HighlightWeekdayMark, days: Array<{ date: string, isMarked: boolean }> };

export type HighlightChartFieldsFragment =
  | HighlightChartFields_HighlightBcsChart_Fragment
  | HighlightChartFields_HighlightColumnChart_Fragment
  | HighlightChartFields_HighlightComparisonChart_Fragment
  | HighlightChartFields_HighlightCountChart_Fragment
  | HighlightChartFields_HighlightDayChart_Fragment
  | HighlightChartFields_HighlightLineChart_Fragment
  | HighlightChartFields_HighlightListChart_Fragment
  | HighlightChartFields_HighlightMemoChart_Fragment
  | HighlightChartFields_HighlightProgressChart_Fragment
  | HighlightChartFields_HighlightRankingChart_Fragment
  | HighlightChartFields_HighlightShareChart_Fragment
  | HighlightChartFields_HighlightTimeChart_Fragment
  | HighlightChartFields_HighlightWeekdayChart_Fragment
;

export class TypedDocumentString<TResult, TVariables>
  extends String
  implements DocumentTypeDecoration<TResult, TVariables>
{
  __apiType?: NonNullable<DocumentTypeDecoration<TResult, TVariables>['__apiType']>;
  private value: string;
  public __meta__?: Record<string, any> | undefined;

  constructor(value: string, __meta__?: Record<string, any> | undefined) {
    super(value);
    this.value = value;
    this.__meta__ = __meta__;
  }

  override toString(): string & DocumentTypeDecoration<TResult, TVariables> {
    return this.value;
  }
}
export const HighlightChartFieldsFragmentDoc = new TypedDocumentString(`
    fragment HighlightChartFields on HighlightChart {
  __typename
  ... on HighlightComparisonChart {
    groups {
      title
      bars {
        label
        value
        valueText
        isEmphasized
      }
    }
    note
  }
  ... on HighlightColumnChart {
    columns {
      label
      value
      valueText
      isEmphasized
    }
    average
    note
  }
  ... on HighlightDayChart {
    days {
      date
      isMarked
    }
    startLabel
    endLabel
    markedLabel
  }
  ... on HighlightShareChart {
    segments {
      label
      value
      valueText
      isEmphasized
    }
  }
  ... on HighlightWeekdayChart {
    days {
      date
      isMarked
    }
    mark
  }
  ... on HighlightCountChart {
    filledCount
    outlinedCount
    note
  }
  ... on HighlightProgressChart {
    startLabel
    currentLabel
    endLabel
    progress
  }
  ... on HighlightTimeChart {
    times
  }
  ... on HighlightListChart {
    items {
      label
      valueText
      isEmphasized
    }
  }
  ... on HighlightRankingChart {
    items {
      label
      value
      valueText
      isEmphasized
    }
  }
  ... on HighlightLineChart {
    lines {
      title
      points {
        date
        value
        valueText
      }
      startLabel
      endLabel
      band {
        min
        max
      }
    }
  }
  ... on HighlightBcsChart {
    score
    previousScore
    note
  }
  ... on HighlightMemoChart {
    body
    caption
  }
}
    `, {"fragmentName":"HighlightChartFields"}) as unknown as TypedDocumentString<HighlightChartFieldsFragment, unknown>;
export const HighlightCardFieldsFragmentDoc = new TypedDocumentString(`
    fragment HighlightCardFields on Highlight {
  kind
  group
  recordTypes
  text
  chart {
    ...HighlightChartFields
  }
}
    fragment HighlightChartFields on HighlightChart {
  __typename
  ... on HighlightComparisonChart {
    groups {
      title
      bars {
        label
        value
        valueText
        isEmphasized
      }
    }
    note
  }
  ... on HighlightColumnChart {
    columns {
      label
      value
      valueText
      isEmphasized
    }
    average
    note
  }
  ... on HighlightDayChart {
    days {
      date
      isMarked
    }
    startLabel
    endLabel
    markedLabel
  }
  ... on HighlightShareChart {
    segments {
      label
      value
      valueText
      isEmphasized
    }
  }
  ... on HighlightWeekdayChart {
    days {
      date
      isMarked
    }
    mark
  }
  ... on HighlightCountChart {
    filledCount
    outlinedCount
    note
  }
  ... on HighlightProgressChart {
    startLabel
    currentLabel
    endLabel
    progress
  }
  ... on HighlightTimeChart {
    times
  }
  ... on HighlightListChart {
    items {
      label
      valueText
      isEmphasized
    }
  }
  ... on HighlightRankingChart {
    items {
      label
      value
      valueText
      isEmphasized
    }
  }
  ... on HighlightLineChart {
    lines {
      title
      points {
        date
        value
        valueText
      }
      startLabel
      endLabel
      band {
        min
        max
      }
    }
  }
  ... on HighlightBcsChart {
    score
    previousScore
    note
  }
  ... on HighlightMemoChart {
    body
    caption
  }
}`, {"fragmentName":"HighlightCardFields"}) as unknown as TypedDocumentString<HighlightCardFieldsFragment, unknown>;
export const CatHighlightsDocument = new TypedDocumentString(`
    query CatHighlights($catId: ID!, $first: Int!) {
  cat(id: $catId) {
    id
    highlights(first: $first) {
      ...HighlightCardFields
    }
  }
}
    fragment HighlightCardFields on Highlight {
  kind
  group
  recordTypes
  text
  chart {
    ...HighlightChartFields
  }
}
fragment HighlightChartFields on HighlightChart {
  __typename
  ... on HighlightComparisonChart {
    groups {
      title
      bars {
        label
        value
        valueText
        isEmphasized
      }
    }
    note
  }
  ... on HighlightColumnChart {
    columns {
      label
      value
      valueText
      isEmphasized
    }
    average
    note
  }
  ... on HighlightDayChart {
    days {
      date
      isMarked
    }
    startLabel
    endLabel
    markedLabel
  }
  ... on HighlightShareChart {
    segments {
      label
      value
      valueText
      isEmphasized
    }
  }
  ... on HighlightWeekdayChart {
    days {
      date
      isMarked
    }
    mark
  }
  ... on HighlightCountChart {
    filledCount
    outlinedCount
    note
  }
  ... on HighlightProgressChart {
    startLabel
    currentLabel
    endLabel
    progress
  }
  ... on HighlightTimeChart {
    times
  }
  ... on HighlightListChart {
    items {
      label
      valueText
      isEmphasized
    }
  }
  ... on HighlightRankingChart {
    items {
      label
      value
      valueText
      isEmphasized
    }
  }
  ... on HighlightLineChart {
    lines {
      title
      points {
        date
        value
        valueText
      }
      startLabel
      endLabel
      band {
        min
        max
      }
    }
  }
  ... on HighlightBcsChart {
    score
    previousScore
    note
  }
  ... on HighlightMemoChart {
    body
    caption
  }
}`) as unknown as TypedDocumentString<CatHighlightsQuery, CatHighlightsQueryVariables>;
export const HighlightsPageDocument = new TypedDocumentString(`
    query HighlightsPage($catId: ID!) {
  cat(id: $catId) {
    id
    name
    highlights {
      ...HighlightCardFields
    }
  }
}
    fragment HighlightCardFields on Highlight {
  kind
  group
  recordTypes
  text
  chart {
    ...HighlightChartFields
  }
}
fragment HighlightChartFields on HighlightChart {
  __typename
  ... on HighlightComparisonChart {
    groups {
      title
      bars {
        label
        value
        valueText
        isEmphasized
      }
    }
    note
  }
  ... on HighlightColumnChart {
    columns {
      label
      value
      valueText
      isEmphasized
    }
    average
    note
  }
  ... on HighlightDayChart {
    days {
      date
      isMarked
    }
    startLabel
    endLabel
    markedLabel
  }
  ... on HighlightShareChart {
    segments {
      label
      value
      valueText
      isEmphasized
    }
  }
  ... on HighlightWeekdayChart {
    days {
      date
      isMarked
    }
    mark
  }
  ... on HighlightCountChart {
    filledCount
    outlinedCount
    note
  }
  ... on HighlightProgressChart {
    startLabel
    currentLabel
    endLabel
    progress
  }
  ... on HighlightTimeChart {
    times
  }
  ... on HighlightListChart {
    items {
      label
      valueText
      isEmphasized
    }
  }
  ... on HighlightRankingChart {
    items {
      label
      value
      valueText
      isEmphasized
    }
  }
  ... on HighlightLineChart {
    lines {
      title
      points {
        date
        value
        valueText
      }
      startLabel
      endLabel
      band {
        min
        max
      }
    }
  }
  ... on HighlightBcsChart {
    score
    previousScore
    note
  }
  ... on HighlightMemoChart {
    body
    caption
  }
}`) as unknown as TypedDocumentString<HighlightsPageQuery, HighlightsPageQueryVariables>;