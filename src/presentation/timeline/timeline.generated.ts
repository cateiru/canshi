import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
/** 抜け毛の量。LESS は少ない、USUAL はいつも通り、MORE は多い */
export type BrushingShedAmount =
  | 'LESS'
  | 'MORE'
  | 'USUAL';

/** 支出のカテゴリ */
export type ExpenseCategory =
  | 'FOOD'
  | 'HOSPITAL'
  | 'HYGIENE'
  | 'MEDICINE'
  | 'OTHER'
  | 'TOY'
  | 'TREAT';

/** 量の記録のしかた。STRICT=厳格モード（量った量を記録する）、APPROXIMATE=あいまいモード（量を段階で記録し、商品ごとの基準量と増減率から推定する） */
export type FeedingMode =
  | 'APPROXIMATE'
  | 'STRICT';

/** 量の単位。G=フードなど重さで量る商品、ML=スープ・ミルクなど液体の商品。商品のカロリー・内容量と、記録・プリセットの量はこの単位になる */
export type FoodAmountUnit =
  | 'G'
  | 'ML';

/** あいまいモードの与えた量。LESS=少なめ、NORMAL=普通（基準量のとおり）、MORE=多め */
export type GivenAmountLevel =
  | 'LESS'
  | 'MORE'
  | 'NORMAL';

/** あいまいモードの残した量。NONE=完食、LITTLE=少し残し、MOST=ほとんど残し */
export type LeftoverLevel =
  | 'LITTLE'
  | 'MOST'
  | 'NONE';

export type MediaKind =
  | 'IMAGE'
  | 'VIDEO';

/** 状態。HARD=硬い、NORMAL=普通、SOFT=柔らかい、LIQUID=水様 */
export type PoopConsistency =
  | 'HARD'
  | 'LIQUID'
  | 'NORMAL'
  | 'SOFT';

export type RecordChangeAction =
  | 'CREATE'
  | 'UPDATE';

/** アイコンを見分けられる AI のアプリ */
export type RecordContributorApp =
  | 'CLAUDE'
  | 'GEMINI'
  | 'META'
  | 'OPENAI'
  | 'PERPLEXITY';

/** USER=画面から、AI=AI との接続から、API=API から */
export type RecordContributorKind =
  | 'AI'
  | 'API'
  | 'USER';

/** 状態。ONGOING=継続中、IMPROVING=改善、RESOLVED=解消 */
export type SymptomStatus =
  | 'IMPROVING'
  | 'ONGOING'
  | 'RESOLVED';

/** タイムラインに出すものの種別。MEMORIAL・BIRTHDAY・ADOPTION は、記録ではなく、猫のプロフィールから求める記念日 */
export type TimelineEntryType =
  | 'ADOPTION'
  | 'BIRTHDAY'
  | 'BRUSHING'
  | 'CLEANING'
  | 'EXPENSE'
  | 'FEEDING'
  | 'HOSPITAL_VISIT'
  | 'MEDICATION_DOSE'
  | 'MEMO'
  | 'MEMORIAL'
  | 'POOP'
  | 'SHAMPOO'
  | 'SYMPTOM'
  | 'VOMIT'
  | 'WATER'
  | 'WEIGHT';

/** 主観評価。MORE=多い、USUAL=いつも通り、LESS=少ない */
export type WaterSubjectiveAmount =
  | 'LESS'
  | 'MORE'
  | 'USUAL';

export type TimelineCalendarQueryVariables = Exact<{
  catId: string;
  from: string;
  to: string;
}>;


export type TimelineCalendarQuery = { cat: { id: string, timelineCalendar: Array<{ date: string, types: Array<TimelineEntryType> }> } | null };

export type TimelineEntriesQueryVariables = Exact<{
  catId: string;
  from: string;
  to: string;
  first?: number | null | undefined;
  after?: string | null | undefined;
  last?: number | null | undefined;
  before?: string | null | undefined;
}>;


export type TimelineEntriesQuery = { cat: { id: string, timeline: { pageInfo: { hasNextPage: boolean, hasPreviousPage: boolean, startCursor: string | null, endCursor: string | null }, edges: Array<{ node: { id: string, type: TimelineEntryType, occurredDate: string, occurredTime: string | null, record:
            | { __typename: 'BrushingRecord', id: string, durationMinutes: number | null, shedAmount: BrushingShedAmount | null, hasMats: boolean, hasSkinIssue: boolean, memo: string | null, contributions: { contributors: Array<{ kind: RecordContributorKind, userName: string, iconMediaAssetId: string | null, clientName: string | null, app: RecordContributorApp | null, tokenName: string | null }>, history: Array<{ action: RecordChangeAction, contributorIndex: number, changedAt: string }> } }
            | { __typename: 'CleaningRecord', id: string, memo: string | null, cleaningTarget: { id: string, name: string }, contributions: { contributors: Array<{ kind: RecordContributorKind, userName: string, iconMediaAssetId: string | null, clientName: string | null, app: RecordContributorApp | null, tokenName: string | null }>, history: Array<{ action: RecordChangeAction, contributorIndex: number, changedAt: string }> } }
            | { __typename: 'Expense', id: string, category: ExpenseCategory, amountYen: number, memo: string | null, media: Array<{ id: string, kind: MediaKind, mimeType: string, url: string, thumbnailUrl: string | null, width: number | null, height: number | null }>, contributions: { contributors: Array<{ kind: RecordContributorKind, userName: string, iconMediaAssetId: string | null, clientName: string | null, app: RecordContributorApp | null, tokenName: string | null }>, history: Array<{ action: RecordChangeAction, contributorIndex: number, changedAt: string }> } }
            | { __typename: 'FeedingRecord', id: string, mode: FeedingMode, memo: string | null, totals: { intakeG: number | null, intakeMl: number | null, kcal: number } | null, items: Array<{ id: string, foodProductName: string, amountUnit: FoodAmountUnit, givenAmountG: number | null, leftoverAmountG: number | null, givenAmountLevel: GivenAmountLevel | null, leftoverLevel: LeftoverLevel | null, foodProduct: { id: string, image: { id: string, thumbnailUrl: string | null } | null } | null }>, contributions: { contributors: Array<{ kind: RecordContributorKind, userName: string, iconMediaAssetId: string | null, clientName: string | null, app: RecordContributorApp | null, tokenName: string | null }>, history: Array<{ action: RecordChangeAction, contributorIndex: number, changedAt: string }> } }
            | { __typename: 'HospitalVisit', id: string, reason: string, symptomId: string | null, media: Array<{ id: string, kind: MediaKind, mimeType: string, url: string, thumbnailUrl: string | null, width: number | null, height: number | null }>, contributions: { contributors: Array<{ kind: RecordContributorKind, userName: string, iconMediaAssetId: string | null, clientName: string | null, app: RecordContributorApp | null, tokenName: string | null }>, history: Array<{ action: RecordChangeAction, contributorIndex: number, changedAt: string }> } }
            | { __typename: 'MedicationDose', id: string, medicationId: string, wasAdministered: boolean, medication: { id: string, name: string } | null, contributions: { contributors: Array<{ kind: RecordContributorKind, userName: string, iconMediaAssetId: string | null, clientName: string | null, app: RecordContributorApp | null, tokenName: string | null }>, history: Array<{ action: RecordChangeAction, contributorIndex: number, changedAt: string }> } }
            | { __typename: 'MemoRecord', id: string, content: string, labels: Array<{ id: string, name: string }>, media: Array<{ id: string, kind: MediaKind, mimeType: string, url: string, thumbnailUrl: string | null, width: number | null, height: number | null }>, contributions: { contributors: Array<{ kind: RecordContributorKind, userName: string, iconMediaAssetId: string | null, clientName: string | null, app: RecordContributorApp | null, tokenName: string | null }>, history: Array<{ action: RecordChangeAction, contributorIndex: number, changedAt: string }> } }
            | { __typename: 'PoopRecord', id: string, consistency: PoopConsistency, hasBlood: boolean, hasForeignObject: boolean, media: Array<{ id: string, kind: MediaKind, mimeType: string, url: string, thumbnailUrl: string | null, width: number | null, height: number | null }>, contributions: { contributors: Array<{ kind: RecordContributorKind, userName: string, iconMediaAssetId: string | null, clientName: string | null, app: RecordContributorApp | null, tokenName: string | null }>, history: Array<{ action: RecordChangeAction, contributorIndex: number, changedAt: string }> } }
            | { __typename: 'ShampooRecord', id: string, memo: string | null, contributions: { contributors: Array<{ kind: RecordContributorKind, userName: string, iconMediaAssetId: string | null, clientName: string | null, app: RecordContributorApp | null, tokenName: string | null }>, history: Array<{ action: RecordChangeAction, contributorIndex: number, changedAt: string }> } }
            | { __typename: 'Symptom', id: string, symptomType: string, status: SymptomStatus, hospitalVisitId: string | null, media: Array<{ id: string, kind: MediaKind, mimeType: string, url: string, thumbnailUrl: string | null, width: number | null, height: number | null }>, contributions: { contributors: Array<{ kind: RecordContributorKind, userName: string, iconMediaAssetId: string | null, clientName: string | null, app: RecordContributorApp | null, tokenName: string | null }>, history: Array<{ action: RecordChangeAction, contributorIndex: number, changedAt: string }> } }
            | { __typename: 'TimelineAdoption', date: string, years: number }
            | { __typename: 'TimelineBirthday', date: string, ageMonths: number }
            | { __typename: 'TimelineMemorial' }
            | { __typename: 'VomitRecord', id: string, hasBlood: boolean, hasForeignObject: boolean, media: Array<{ id: string, kind: MediaKind, mimeType: string, url: string, thumbnailUrl: string | null, width: number | null, height: number | null }>, contributions: { contributors: Array<{ kind: RecordContributorKind, userName: string, iconMediaAssetId: string | null, clientName: string | null, app: RecordContributorApp | null, tokenName: string | null }>, history: Array<{ action: RecordChangeAction, contributorIndex: number, changedAt: string }> } }
            | { __typename: 'WaterRecord', id: string, suppliedAmountMl: number, estimatedIntakeMl: number | null, hasSpill: boolean, subjectiveAmount: WaterSubjectiveAmount | null, contributions: { contributors: Array<{ kind: RecordContributorKind, userName: string, iconMediaAssetId: string | null, clientName: string | null, app: RecordContributorApp | null, tokenName: string | null }>, history: Array<{ action: RecordChangeAction, contributorIndex: number, changedAt: string }> } }
            | { __typename: 'WeightRecord', id: string, catWeightKg: number, bcs: number | null, memo: string | null, contributions: { contributors: Array<{ kind: RecordContributorKind, userName: string, iconMediaAssetId: string | null, clientName: string | null, app: RecordContributorApp | null, tokenName: string | null }>, history: Array<{ action: RecordChangeAction, contributorIndex: number, changedAt: string }> } }
           } }> } } | null };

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

export const TimelineCalendarDocument = new TypedDocumentString(`
    query TimelineCalendar($catId: ID!, $from: LocalDate!, $to: LocalDate!) {
  cat(id: $catId) {
    id
    timelineCalendar(from: $from, to: $to) {
      date
      types
    }
  }
}
    `) as unknown as TypedDocumentString<TimelineCalendarQuery, TimelineCalendarQueryVariables>;
export const TimelineEntriesDocument = new TypedDocumentString(`
    query TimelineEntries($catId: ID!, $from: LocalDate!, $to: LocalDate!, $first: Int, $after: String, $last: Int, $before: String) {
  cat(id: $catId) {
    id
    timeline(
      from: $from
      to: $to
      first: $first
      after: $after
      last: $last
      before: $before
    ) {
      pageInfo {
        hasNextPage
        hasPreviousPage
        startCursor
        endCursor
      }
      edges {
        node {
          id
          type
          occurredDate
          occurredTime
          record {
            __typename
            ... on TimelineBirthday {
              date
              ageMonths
            }
            ... on TimelineAdoption {
              date
              years
            }
            ... on FeedingRecord {
              id
              mode
              memo
              totals {
                intakeG
                intakeMl
                kcal
              }
              items {
                id
                foodProductName
                ...FeedingItemAmounts
                foodProduct {
                  id
                  image {
                    id
                    thumbnailUrl
                  }
                }
              }
              contributions {
                ...RecordContributionsFields
              }
            }
            ... on PoopRecord {
              id
              consistency
              hasBlood
              hasForeignObject
              media {
                ...MediaAssetFields
              }
              contributions {
                ...RecordContributionsFields
              }
            }
            ... on WeightRecord {
              id
              catWeightKg
              bcs
              memo
              contributions {
                ...RecordContributionsFields
              }
            }
            ... on VomitRecord {
              id
              hasBlood
              hasForeignObject
              media {
                ...MediaAssetFields
              }
              contributions {
                ...RecordContributionsFields
              }
            }
            ... on WaterRecord {
              id
              suppliedAmountMl
              estimatedIntakeMl
              hasSpill
              subjectiveAmount
              contributions {
                ...RecordContributionsFields
              }
            }
            ... on ShampooRecord {
              id
              memo
              contributions {
                ...RecordContributionsFields
              }
            }
            ... on BrushingRecord {
              id
              durationMinutes
              shedAmount
              hasMats
              hasSkinIssue
              memo
              contributions {
                ...RecordContributionsFields
              }
            }
            ... on CleaningRecord {
              id
              memo
              cleaningTarget {
                id
                name
              }
              contributions {
                ...RecordContributionsFields
              }
            }
            ... on Symptom {
              id
              symptomType
              status
              hospitalVisitId
              media {
                ...MediaAssetFields
              }
              contributions {
                ...RecordContributionsFields
              }
            }
            ... on MedicationDose {
              id
              medicationId
              wasAdministered
              medication {
                id
                name
              }
              contributions {
                ...RecordContributionsFields
              }
            }
            ... on HospitalVisit {
              id
              reason
              symptomId
              media {
                ...MediaAssetFields
              }
              contributions {
                ...RecordContributionsFields
              }
            }
            ... on Expense {
              id
              category
              amountYen
              memo
              media {
                ...MediaAssetFields
              }
              contributions {
                ...RecordContributionsFields
              }
            }
            ... on MemoRecord {
              id
              content
              labels {
                id
                name
              }
              media {
                ...MediaAssetFields
              }
              contributions {
                ...RecordContributionsFields
              }
            }
          }
        }
      }
    }
  }
}
    fragment FeedingItemAmounts on FeedingRecordItem {
  amountUnit
  givenAmountG
  leftoverAmountG
  givenAmountLevel
  leftoverLevel
}
fragment RecordContributionsFields on RecordContributions {
  contributors {
    kind
    userName
    iconMediaAssetId
    clientName
    app
    tokenName
  }
  history {
    action
    contributorIndex
    changedAt
  }
}
fragment MediaAssetFields on MediaAsset {
  id
  kind
  mimeType
  url
  thumbnailUrl
  width
  height
}`) as unknown as TypedDocumentString<TimelineEntriesQuery, TimelineEntriesQueryVariables>;