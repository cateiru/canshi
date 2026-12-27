import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
export type CreateExpenseInput = {
  /** 0〜99999999 */
  amountYen: number;
  /** 関連するねこ。支出の家のねこに限る。メモリーへ移したねこは、新しく加えられない */
  catIds?: Array<string> | null | undefined;
  category: ExpenseCategory;
  /** 病院代として紐付ける通院の記録（linkableHospitalVisits で読める、支出日と同じ日のもの）。category が HOSPITAL のときだけ紐付き、通院したねこは関連するねこにも加わる */
  hospitalVisitIds?: Array<string> | null | undefined;
  /** 支出を管理する家。記録した後は変えられない */
  householdId: string;
  /** 添付する写真・動画の ID を、表示する順に並べたもの。先にアップロードした下書き（POST /api/media/uploads の応答の ID）と、もう付いているものを指定する。省略すると変えず、含めなかったもの（null なら全部）は削除する */
  mediaAssetIds?: Array<string> | null | undefined;
  /** 500 文字以内 */
  memo?: string | null | undefined;
  spentDate: string;
};

/** 支出のカテゴリ */
export type ExpenseCategory =
  | 'FOOD'
  | 'HOSPITAL'
  | 'HYGIENE'
  | 'MEDICINE'
  | 'OTHER'
  | 'TOY'
  | 'TREAT';

export type MediaKind =
  | 'IMAGE'
  | 'VIDEO';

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

/** 省略した項目は変えない。null を指定すると空にする（空にできる項目だけ） */
export type UpdateExpenseInput = {
  /** 0〜99999999 */
  amountYen?: number | null | undefined;
  /** 関連するねこ。支出の家のねこに限る。メモリーへ移したねこは、新しく加えられない。指定すると置き換える */
  catIds?: Array<string> | null | undefined;
  /** HOSPITAL 以外にすると、通院の記録との紐付けが外れる */
  category?: ExpenseCategory | null | undefined;
  /** 病院代として紐付ける通院の記録（linkableHospitalVisits で読める、支出日と同じ日のもの）。category が HOSPITAL のときだけ紐付き、通院したねこは関連するねこにも加わる。指定すると置き換える */
  hospitalVisitIds?: Array<string> | null | undefined;
  /** 添付する写真・動画の ID を、表示する順に並べたもの。先にアップロードした下書き（POST /api/media/uploads の応答の ID）と、もう付いているものを指定する。省略すると変えず、含めなかったもの（null なら全部）は削除する */
  mediaAssetIds?: Array<string> | null | undefined;
  /** 500 文字以内 */
  memo?: string | null | undefined;
  spentDate?: string | null | undefined;
};

export type ExpensesPageQueryVariables = Exact<{
  catId: string;
  all: boolean;
  from: string;
  to: string;
  after?: string | null | undefined;
  before?: string | null | undefined;
}>;


export type ExpensesPageQuery = { cat: { id: string, name: string, memorialDate: string | null, expenses?: { pageInfo: { hasNextPage: boolean, hasPreviousPage: boolean, startCursor: string | null, endCursor: string | null }, edges: Array<{ node: { id: string, spentDate: string, amountYen: number, category: ExpenseCategory, memo: string | null, cats: Array<{ id: string, name: string }>, hospitalVisits: Array<{ id: string, visitedDate: string, reason: string, cat: { id: string, name: string } }>, media: Array<{ id: string, kind: MediaKind, mimeType: string, url: string, thumbnailUrl: string | null, width: number | null, height: number | null }>, contributions: { contributors: Array<{ kind: RecordContributorKind, userName: string, iconMediaAssetId: string | null, clientName: string | null, app: RecordContributorApp | null, tokenName: string | null }>, history: Array<{ action: RecordChangeAction, contributorIndex: number, changedAt: string }> } } }> }, expenseMonths?: Array<{ amountYen: number, count: number, categories: Array<{ category: ExpenseCategory, amountYen: number }> }>, household?: { id: string, expenses: { pageInfo: { hasNextPage: boolean, hasPreviousPage: boolean, startCursor: string | null, endCursor: string | null }, edges: Array<{ node: { id: string, spentDate: string, amountYen: number, category: ExpenseCategory, memo: string | null, cats: Array<{ id: string, name: string }>, hospitalVisits: Array<{ id: string, visitedDate: string, reason: string, cat: { id: string, name: string } }>, media: Array<{ id: string, kind: MediaKind, mimeType: string, url: string, thumbnailUrl: string | null, width: number | null, height: number | null }>, contributions: { contributors: Array<{ kind: RecordContributorKind, userName: string, iconMediaAssetId: string | null, clientName: string | null, app: RecordContributorApp | null, tokenName: string | null }>, history: Array<{ action: RecordChangeAction, contributorIndex: number, changedAt: string }> } } }> }, expenseMonths: Array<{ amountYen: number, count: number, categories: Array<{ category: ExpenseCategory, amountYen: number }> }> } } | null };

export type ExpenseListPageFragment = { pageInfo: { hasNextPage: boolean, hasPreviousPage: boolean, startCursor: string | null, endCursor: string | null }, edges: Array<{ node: { id: string, spentDate: string, amountYen: number, category: ExpenseCategory, memo: string | null, cats: Array<{ id: string, name: string }>, hospitalVisits: Array<{ id: string, visitedDate: string, reason: string, cat: { id: string, name: string } }>, media: Array<{ id: string, kind: MediaKind, mimeType: string, url: string, thumbnailUrl: string | null, width: number | null, height: number | null }>, contributions: { contributors: Array<{ kind: RecordContributorKind, userName: string, iconMediaAssetId: string | null, clientName: string | null, app: RecordContributorApp | null, tokenName: string | null }>, history: Array<{ action: RecordChangeAction, contributorIndex: number, changedAt: string }> } } }> };

export type ExpenseListItemFragment = { id: string, spentDate: string, amountYen: number, category: ExpenseCategory, memo: string | null, cats: Array<{ id: string, name: string }>, hospitalVisits: Array<{ id: string, visitedDate: string, reason: string, cat: { id: string, name: string } }>, media: Array<{ id: string, kind: MediaKind, mimeType: string, url: string, thumbnailUrl: string | null, width: number | null, height: number | null }>, contributions: { contributors: Array<{ kind: RecordContributorKind, userName: string, iconMediaAssetId: string | null, clientName: string | null, app: RecordContributorApp | null, tokenName: string | null }>, history: Array<{ action: RecordChangeAction, contributorIndex: number, changedAt: string }> } };

export type ExpenseMonthTotalFragment = { amountYen: number, count: number, categories: Array<{ category: ExpenseCategory, amountYen: number }> };

export type ExpenseChartQueryVariables = Exact<{
  catId: string;
  all: boolean;
  from: string;
  to: string;
}>;


export type ExpenseChartQuery = { cat: { id: string, expenseMonths?: Array<{ year: number, month: number, categories: Array<{ category: ExpenseCategory, amountYen: number }> }>, household?: { id: string, expenseMonths: Array<{ year: number, month: number, categories: Array<{ category: ExpenseCategory, amountYen: number }> }> } } | null };

export type ExpenseChartMonthFragment = { year: number, month: number, categories: Array<{ category: ExpenseCategory, amountYen: number }> };

export type NewExpensePageQueryVariables = Exact<{
  catId: string;
}>;


export type NewExpensePageQuery = { cat: { id: string, name: string, memorialDate: string | null, household: { id: string, cats: Array<{ id: string, name: string, memorialDate: string | null }> } } | null };

export type EditExpensePageQueryVariables = Exact<{
  catId: string;
  id: string;
}>;


export type EditExpensePageQuery = { cat: { id: string, name: string, memorialDate: string | null, household: { id: string, cats: Array<{ id: string, name: string, memorialDate: string | null }> } } | null, expense: { id: string, spentDate: string, amountYen: number, category: ExpenseCategory, memo: string | null, household: { id: string }, cats: Array<{ id: string }>, hospitalVisits: Array<{ id: string }>, media: Array<{ id: string, kind: MediaKind, mimeType: string, url: string, thumbnailUrl: string | null, width: number | null, height: number | null }> } | null };

export type ExpenseFormCatFragment = { id: string, name: string, memorialDate: string | null, household: { id: string, cats: Array<{ id: string, name: string, memorialDate: string | null }> } };

export type ExpenseFormValuesFragment = { id: string, spentDate: string, amountYen: number, category: ExpenseCategory, memo: string | null, cats: Array<{ id: string }>, hospitalVisits: Array<{ id: string }>, media: Array<{ id: string, kind: MediaKind, mimeType: string, url: string, thumbnailUrl: string | null, width: number | null, height: number | null }> };

export type LinkableHospitalVisitsQueryVariables = Exact<{
  householdId: string;
  date: string;
  expenseId?: string | null | undefined;
}>;


export type LinkableHospitalVisitsQuery = { linkableHospitalVisits: Array<{ id: string, visitedDate: string, visitedTime: string, reason: string, cat: { id: string, name: string }, expense: { id: string } | null }> };

export type LinkableHospitalVisitFragment = { id: string, visitedDate: string, visitedTime: string, reason: string, cat: { id: string, name: string }, expense: { id: string } | null };

export type CreateExpenseMutationVariables = Exact<{
  input: CreateExpenseInput;
}>;


export type CreateExpenseMutation = { createExpense: { record: { id: string }, mediaError: { message: string } | null } };

export type UpdateExpenseMutationVariables = Exact<{
  id: string;
  input: UpdateExpenseInput;
}>;


export type UpdateExpenseMutation = { updateExpense: { record: { id: string }, mediaError: { message: string } | null } };

export type DeleteExpenseMutationVariables = Exact<{
  id: string;
}>;


export type DeleteExpenseMutation = { deleteExpense: string };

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
export const ExpenseListItemFragmentDoc = new TypedDocumentString(`
    fragment ExpenseListItem on Expense {
  id
  spentDate
  amountYen
  category
  memo
  cats {
    id
    name
  }
  hospitalVisits {
    id
    visitedDate
    reason
    cat {
      id
      name
    }
  }
  media {
    ...MediaAssetFields
  }
  contributions {
    ...RecordContributionsFields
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
}`, {"fragmentName":"ExpenseListItem"}) as unknown as TypedDocumentString<ExpenseListItemFragment, unknown>;
export const ExpenseListPageFragmentDoc = new TypedDocumentString(`
    fragment ExpenseListPage on ExpenseConnection {
  pageInfo {
    hasNextPage
    hasPreviousPage
    startCursor
    endCursor
  }
  edges {
    node {
      ...ExpenseListItem
    }
  }
}
    fragment ExpenseListItem on Expense {
  id
  spentDate
  amountYen
  category
  memo
  cats {
    id
    name
  }
  hospitalVisits {
    id
    visitedDate
    reason
    cat {
      id
      name
    }
  }
  media {
    ...MediaAssetFields
  }
  contributions {
    ...RecordContributionsFields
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
}`, {"fragmentName":"ExpenseListPage"}) as unknown as TypedDocumentString<ExpenseListPageFragment, unknown>;
export const ExpenseMonthTotalFragmentDoc = new TypedDocumentString(`
    fragment ExpenseMonthTotal on ExpenseMonth {
  amountYen
  count
  categories {
    category
    amountYen
  }
}
    `, {"fragmentName":"ExpenseMonthTotal"}) as unknown as TypedDocumentString<ExpenseMonthTotalFragment, unknown>;
export const ExpenseChartMonthFragmentDoc = new TypedDocumentString(`
    fragment ExpenseChartMonth on ExpenseMonth {
  year
  month
  categories {
    category
    amountYen
  }
}
    `, {"fragmentName":"ExpenseChartMonth"}) as unknown as TypedDocumentString<ExpenseChartMonthFragment, unknown>;
export const ExpenseFormCatFragmentDoc = new TypedDocumentString(`
    fragment ExpenseFormCat on Cat {
  id
  name
  memorialDate
  household {
    id
    cats {
      id
      name
      memorialDate
    }
  }
}
    `, {"fragmentName":"ExpenseFormCat"}) as unknown as TypedDocumentString<ExpenseFormCatFragment, unknown>;
export const ExpenseFormValuesFragmentDoc = new TypedDocumentString(`
    fragment ExpenseFormValues on Expense {
  id
  spentDate
  amountYen
  category
  memo
  cats {
    id
  }
  hospitalVisits {
    id
  }
  media {
    ...MediaAssetFields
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
}`, {"fragmentName":"ExpenseFormValues"}) as unknown as TypedDocumentString<ExpenseFormValuesFragment, unknown>;
export const LinkableHospitalVisitFragmentDoc = new TypedDocumentString(`
    fragment LinkableHospitalVisit on HospitalVisit {
  id
  visitedDate
  visitedTime
  reason
  cat {
    id
    name
  }
  expense {
    id
  }
}
    `, {"fragmentName":"LinkableHospitalVisit"}) as unknown as TypedDocumentString<LinkableHospitalVisitFragment, unknown>;
export const ExpensesPageDocument = new TypedDocumentString(`
    query ExpensesPage($catId: ID!, $all: Boolean!, $from: LocalDate!, $to: LocalDate!, $after: String, $before: String) {
  cat(id: $catId) {
    id
    name
    memorialDate
    expenses(from: $from, to: $to, after: $after, before: $before) @skip(if: $all) {
      ...ExpenseListPage
    }
    expenseMonths(from: $from, to: $to) @skip(if: $all) {
      ...ExpenseMonthTotal
    }
    household @include(if: $all) {
      id
      expenses(from: $from, to: $to, after: $after, before: $before) {
        ...ExpenseListPage
      }
      expenseMonths(from: $from, to: $to) {
        ...ExpenseMonthTotal
      }
    }
  }
}
    fragment ExpenseListPage on ExpenseConnection {
  pageInfo {
    hasNextPage
    hasPreviousPage
    startCursor
    endCursor
  }
  edges {
    node {
      ...ExpenseListItem
    }
  }
}
fragment ExpenseListItem on Expense {
  id
  spentDate
  amountYen
  category
  memo
  cats {
    id
    name
  }
  hospitalVisits {
    id
    visitedDate
    reason
    cat {
      id
      name
    }
  }
  media {
    ...MediaAssetFields
  }
  contributions {
    ...RecordContributionsFields
  }
}
fragment ExpenseMonthTotal on ExpenseMonth {
  amountYen
  count
  categories {
    category
    amountYen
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
}`) as unknown as TypedDocumentString<ExpensesPageQuery, ExpensesPageQueryVariables>;
export const ExpenseChartDocument = new TypedDocumentString(`
    query ExpenseChart($catId: ID!, $all: Boolean!, $from: LocalDate!, $to: LocalDate!) {
  cat(id: $catId) {
    id
    expenseMonths(from: $from, to: $to) @skip(if: $all) {
      ...ExpenseChartMonth
    }
    household @include(if: $all) {
      id
      expenseMonths(from: $from, to: $to) {
        ...ExpenseChartMonth
      }
    }
  }
}
    fragment ExpenseChartMonth on ExpenseMonth {
  year
  month
  categories {
    category
    amountYen
  }
}`) as unknown as TypedDocumentString<ExpenseChartQuery, ExpenseChartQueryVariables>;
export const NewExpensePageDocument = new TypedDocumentString(`
    query NewExpensePage($catId: ID!) {
  cat(id: $catId) {
    ...ExpenseFormCat
  }
}
    fragment ExpenseFormCat on Cat {
  id
  name
  memorialDate
  household {
    id
    cats {
      id
      name
      memorialDate
    }
  }
}`) as unknown as TypedDocumentString<NewExpensePageQuery, NewExpensePageQueryVariables>;
export const EditExpensePageDocument = new TypedDocumentString(`
    query EditExpensePage($catId: ID!, $id: ID!) {
  cat(id: $catId) {
    ...ExpenseFormCat
  }
  expense(id: $id) {
    id
    household {
      id
    }
    ...ExpenseFormValues
  }
}
    fragment ExpenseFormCat on Cat {
  id
  name
  memorialDate
  household {
    id
    cats {
      id
      name
      memorialDate
    }
  }
}
fragment ExpenseFormValues on Expense {
  id
  spentDate
  amountYen
  category
  memo
  cats {
    id
  }
  hospitalVisits {
    id
  }
  media {
    ...MediaAssetFields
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
}`) as unknown as TypedDocumentString<EditExpensePageQuery, EditExpensePageQueryVariables>;
export const LinkableHospitalVisitsDocument = new TypedDocumentString(`
    query LinkableHospitalVisits($householdId: ID!, $date: LocalDate!, $expenseId: ID) {
  linkableHospitalVisits(
    householdId: $householdId
    date: $date
    expenseId: $expenseId
  ) {
    ...LinkableHospitalVisit
  }
}
    fragment LinkableHospitalVisit on HospitalVisit {
  id
  visitedDate
  visitedTime
  reason
  cat {
    id
    name
  }
  expense {
    id
  }
}`) as unknown as TypedDocumentString<LinkableHospitalVisitsQuery, LinkableHospitalVisitsQueryVariables>;
export const CreateExpenseDocument = new TypedDocumentString(`
    mutation CreateExpense($input: CreateExpenseInput!) {
  createExpense(input: $input) {
    record {
      id
    }
    mediaError {
      message
    }
  }
}
    `) as unknown as TypedDocumentString<CreateExpenseMutation, CreateExpenseMutationVariables>;
export const UpdateExpenseDocument = new TypedDocumentString(`
    mutation UpdateExpense($id: ID!, $input: UpdateExpenseInput!) {
  updateExpense(id: $id, input: $input) {
    record {
      id
    }
    mediaError {
      message
    }
  }
}
    `) as unknown as TypedDocumentString<UpdateExpenseMutation, UpdateExpenseMutationVariables>;
export const DeleteExpenseDocument = new TypedDocumentString(`
    mutation DeleteExpense($id: ID!) {
  deleteExpense(id: $id)
}
    `) as unknown as TypedDocumentString<DeleteExpenseMutation, DeleteExpenseMutationVariables>;