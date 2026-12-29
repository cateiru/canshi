import type { z } from "zod";
import { findMemorialCatErrors } from "@/application/expenses/memorialCats";
import {
  createExpense,
  deleteExpense,
  type SaveExpenseResult,
  updateExpense,
} from "@/application/expenses/mutations";
import {
  EXPENSE_CATEGORIES,
  type ExpenseCategory,
  type ExpenseRecord,
  type HospitalVisit,
} from "@/db/schema";
import {
  type ExpenseCategoryTotal,
  sumExpenseAmounts,
  sumExpenseAmountsByCategory,
} from "@/domain/expenses/calculations";
import { EXPENSE_MEDIA_TYPE } from "@/domain/expenses/media";
import { expenseFormSchema } from "@/domain/expenses/schema";
import { catRef, loadCats } from "@/features/cats/presentation/graphql";
import {
  type GraphqlBuilder,
  graphqlObjectRef,
} from "@/features/graphql/presentation/builder";
import { defineRecordConnectionField } from "@/features/graphql/presentation/catRecord";
import type { GraphqlContext } from "@/features/graphql/presentation/context";
import {
  dateRangeArgs,
  parseDateArg,
  toDateRange,
} from "@/features/graphql/presentation/dateRange";
import { graphqlEnumValues } from "@/features/graphql/presentation/enumValues";
import {
  invalidInputError,
  notFoundError,
  parseGraphqlInput,
} from "@/features/graphql/presentation/errors";
import { graphqlLoader } from "@/features/graphql/presentation/loader";
import { defineConnectionType } from "@/features/graphql/presentation/pagination";
import {
  defineSavePayload,
  type SaveResult,
} from "@/features/graphql/presentation/savePayload";
import {
  hospitalVisitRef,
  loadHospitalVisit,
} from "@/features/hospital-visits/presentation/graphql";
import {
  householdRef,
  loadHousehold,
} from "@/features/households/presentation/graphql";
import { requireHousehold } from "@/features/households/presentation/graphqlAccess";
import {
  MEDIA_ASSET_IDS_INPUT,
  recordMediaField,
  saveInputMedia,
} from "@/features/media/presentation/graphql";
import {
  loadRecordContributions,
  recordContributionsRef,
} from "@/features/record-contributors/presentation/graphql";
import { splitDateTimeUtc } from "@/features/shared/datetime";
import type { YearMonth } from "@/features/shared/yearMonth";
import {
  countExpenses,
  type ExpenseOwner,
  listExpensePages,
  listMonthlyExpenseTotals,
  type MonthlyExpenseTotal,
} from "@/infrastructure/expenses/ownerQueries";
import {
  getExpenseRecordForUser,
  listCatIdsByExpenseRecords,
  listExpenseRecordsByHospitalVisitIds,
  listHospitalExpenseRecordsOnDate,
  listHospitalVisitIdsByExpenseRecords,
} from "@/infrastructure/expenses/queries";
import { listHospitalVisitsOnDate } from "@/infrastructure/hospital-visits/queries";
import { toExpenseFormValues } from "./formValues";

/** 支出の記録。ログイン中のユーザーが所属する家のものだけを返す */
export const expenseRef = graphqlObjectRef<ExpenseRecord>("Expense");

/** 1 か月分の支出の、カテゴリごとの合計 */
type ExpenseMonth = YearMonth & { totals: MonthlyExpenseTotal[] };

const expenseMonthRef = graphqlObjectRef<ExpenseMonth>("ExpenseMonth");

const categoryTotalRef = graphqlObjectRef<ExpenseCategoryTotal>(
  "ExpenseCategoryTotal",
);

const catIdsLoader = graphqlLoader<string[]>((expenseIds, _args, { env }) =>
  listCatIdsByExpenseRecords(expenseIds, env.DB),
);

const hospitalVisitIdsLoader = graphqlLoader<string[]>(
  (expenseIds, _args, { env }) =>
    listHospitalVisitIdsByExpenseRecords(expenseIds, env.DB),
);

const visitExpenseLoader = graphqlLoader<ExpenseRecord>(
  (visitIds, _args, { env }) =>
    listExpenseRecordsByHospitalVisitIds(visitIds, env.DB),
);

const monthlyTotalsLoader = graphqlLoader(
  (
    ownerIds,
    { owner, range }: { owner: ExpenseOwner; range: Range },
    { env },
  ) => listMonthlyExpenseTotals(owner, ownerIds, range, env.DB),
);
type Range = ReturnType<typeof toDateRange>;

/** 1 件の支出に紐付くねこ・通院の数の目安（クエリの上限を数えるのに使う） */
const TYPICAL_LINKS = 2;
/** 支出の画面のグラフに表示する月数と、カテゴリの数 */
const TYPICAL_MONTHS = 12;

const HOSPITAL_VISIT_IDS_DESCRIPTION =
  "病院代として紐付ける通院の記録（linkableHospitalVisits で読める、支出日と同じ日のもの）。category が HOSPITAL のときだけ紐付き、通院したねこは関連するねこにも加わる";
const CAT_IDS_DESCRIPTION =
  "関連するねこ。支出の家のねこに限る。メモリーへ移したねこは、新しく加えられない";

/** 支出の記録を返す。所属していない家の記録は、存在しないものと区別しない */
async function requireExpense(
  { user, env }: GraphqlContext,
  id: string,
): Promise<ExpenseRecord & { householdId: string }> {
  const expense = await getExpenseRecordForUser(user.id, id, env.DB);
  if (!expense) {
    throw notFoundError("支出記録");
  }
  // 所属する家から引いた支出には、必ず家がある
  return { ...expense, householdId: expense.householdId as string };
}

/** 1 件の金額の上限は Int に収まるが、合計は超えうる */
const TOTAL_AMOUNT_DESCRIPTION =
  "合計の金額（円）。整数だが、Int の範囲を超えうるため Float にする";

export function defineExpenseGraphql(builder: GraphqlBuilder) {
  const ExpenseCategoryEnum = builder.enumType("ExpenseCategory", {
    description: "支出のカテゴリ",
    values: graphqlEnumValues(EXPENSE_CATEGORIES),
  });

  builder.objectType(expenseRef(builder), {
    description: "支出の記録。家に属し、関連するねこ・通院の記録を持つ",
    fields: (t) => ({
      id: t.exposeID("id"),
      household: t.field({
        type: householdRef(builder),
        description: "支出を管理する家。記録した後は変えられない",
        resolve: (expense, _args, ctx) =>
          loadHousehold(ctx, expense.householdId),
      }),
      spentDate: t.field({
        type: "LocalDate",
        description: "支出日",
        resolve: ({ spentAt }) => splitDateTimeUtc(spentAt).date,
      }),
      amountYen: t.exposeInt("amountYen", { description: "金額（円）" }),
      category: t.expose("category", { type: ExpenseCategoryEnum }),
      memo: t.exposeString("memo", { nullable: true }),
      cats: t.field({
        type: [catRef(builder)],
        description: "関連するねこ。登録した順。なければ、家のねこで共通の支出",
        complexity: { field: 1, multiplier: TYPICAL_LINKS },
        resolve: async ({ id }, _args, ctx) =>
          loadCats(ctx, (await catIdsLoader(ctx, null).load(id)) ?? []),
      }),
      hospitalVisits: t.field({
        type: [hospitalVisitRef(builder)],
        description: "病院代として紐付いた通院の記録。受診日時の順",
        complexity: { field: 1, multiplier: TYPICAL_LINKS },
        resolve: async ({ id }, _args, ctx) => {
          const visitIds =
            (await hospitalVisitIdsLoader(ctx, null).load(id)) ?? [];
          const visits = await Promise.all(
            visitIds.map((visitId) => loadHospitalVisit(ctx, visitId)),
          );
          return visits.filter((visit): visit is HospitalVisit => !!visit);
        },
      }),
      media: t.field(recordMediaField(builder, EXPENSE_MEDIA_TYPE)),
      createdAt: t.expose("createdAt", { type: "DateTime" }),
      updatedAt: t.expose("updatedAt", { type: "DateTime" }),
      contributions: t.field({
        type: recordContributionsRef(builder),
        resolve: ({ id }, _args, ctx) =>
          loadRecordContributions(ctx, "expense", id),
      }),
    }),
  });

  builder.objectField(hospitalVisitRef(builder), "expense", (t) =>
    t.field({
      type: expenseRef(builder),
      nullable: true,
      description:
        "病院代の支出の記録。まとめて支払ったときは、ほかの通院と同じ記録になる",
      resolve: async ({ id }, _args, ctx) =>
        (await visitExpenseLoader(ctx, null).load(id)) ?? null,
    }),
  );

  builder.objectType(categoryTotalRef(builder), {
    description: "カテゴリごとの支出の合計",
    fields: (t) => ({
      category: t.expose("category", { type: ExpenseCategoryEnum }),
      amountYen: t.exposeFloat("amountYen", {
        description: TOTAL_AMOUNT_DESCRIPTION,
      }),
    }),
  });
  builder.objectType(expenseMonthRef(builder), {
    description: "1 か月分の支出の合計",
    fields: (t) => ({
      year: t.exposeInt("year"),
      month: t.exposeInt("month", { description: "1〜12" }),
      amountYen: t.float({
        description: TOTAL_AMOUNT_DESCRIPTION,
        resolve: ({ totals }) => sumExpenseAmounts(totals),
      }),
      count: t.int({
        description: "支出の件数",
        resolve: ({ totals }) =>
          totals.reduce((sum, { count }) => sum + count, 0),
      }),
      categories: t.field({
        type: [categoryTotalRef(builder)],
        description:
          "カテゴリごとの合計。金額の多い順で、支出のないカテゴリは含まない",
        complexity: { field: 1, multiplier: EXPENSE_CATEGORIES.length },
        resolve: ({ totals }) => sumExpenseAmountsByCategory(totals),
      }),
    }),
  });

  const connection = defineConnectionType(
    builder,
    "Expense",
    expenseRef(builder),
    ({ spentAt }) => spentAt,
  );
  const defineExpenseLists = (
    owner: ExpenseOwner,
    parent: Parameters<typeof defineRecordConnectionField>[1],
    label: string,
  ) => {
    defineRecordConnectionField(builder, parent, "expenses", {
      connection,
      description: `${label}。支出日の新しい順`,
      filtersByDate: true,
      listPages: (ownerIds, page, d1) =>
        listExpensePages(owner, ownerIds, page, d1),
      count: (ownerIds, d1, range) => countExpenses(owner, ownerIds, range, d1),
    });
    builder.objectField(parent, "expenseMonths", (t) =>
      t.field({
        type: [expenseMonthRef(builder)],
        description: `${label}の、月ごとの合計。支出のあった月だけを古い順に返す`,
        args: dateRangeArgs(builder),
        complexity: { field: 1, multiplier: TYPICAL_MONTHS },
        resolve: async ({ id }, args, ctx) =>
          groupByMonth(
            (await monthlyTotalsLoader(ctx, {
              owner,
              range: toDateRange(args),
            }).load(id)) ?? [],
          ),
      }),
    );
  };
  defineExpenseLists("household", householdRef(builder), "家の支出");
  defineExpenseLists(
    "cat",
    catRef(builder),
    "関連するねこに、このねこを含む支出",
  );

  builder.queryFields((t) => ({
    expense: t.field({
      type: expenseRef(builder),
      directives: { api: {} },
      nullable: true,
      description:
        "支出の記録 1 件。存在しない・所属していない家の記録は、どちらも NOT_FOUND",
      args: { id: t.arg.id({ required: true }) },
      resolve: (_root, { id }, ctx) => requireExpense(ctx, id),
    }),
    linkableHospitalVisits: t.field({
      type: [hospitalVisitRef(builder)],
      directives: { api: {} },
      description:
        "支出の記録に紐付ける候補の、家のねこの通院の記録。受診日時の順。ほかの支出と紐付いているもの（HospitalVisit.expense が別の支出）は紐付けられない",
      args: {
        householdId: t.arg.id({ required: true }),
        date: t.arg({
          type: "LocalDate",
          required: true,
          description: "支出日。この日の通院を返す",
        }),
        expenseId: t.arg.id({
          description:
            "編集している支出の記録。日付がずれていても、もう紐付いている通院を含める",
        }),
      },
      resolve: async (_root, { householdId, date, expenseId }, ctx) => {
        const household = await requireHousehold(ctx, householdId);
        const candidates = await listHospitalVisitsOnDate(
          household.id,
          parseDateArg("date", date),
          expenseId,
          ctx.env.DB,
        );
        const visits = await Promise.all(
          candidates.map(({ id }) => loadHospitalVisit(ctx, id)),
        );
        return visits.filter((visit): visit is HospitalVisit => !!visit);
      },
    }),
    linkableExpenses: t.field({
      type: [expenseRef(builder)],
      directives: { api: {} },
      description:
        "通院の記録に紐付ける候補の、家の支出の記録（カテゴリが HOSPITAL のもの）。記録した順。createHospitalVisit の linkExpenseRecordId に渡せる",
      args: {
        householdId: t.arg.id({ required: true }),
        date: t.arg({
          type: "LocalDate",
          required: true,
          description: "受診日。この日の支出を返す",
        }),
      },
      resolve: async (_root, { householdId, date }, ctx) => {
        const household = await requireHousehold(ctx, householdId);
        return listHospitalExpenseRecordsOnDate(
          household.id,
          parseDateArg("date", date),
          ctx.env.DB,
        );
      },
    }),
  }));

  const CreateExpenseInput = builder.inputType("CreateExpenseInput", {
    fields: (t) => ({
      householdId: t.id({
        required: true,
        description: "支出を管理する家。記録した後は変えられない",
      }),
      spentDate: t.field({ type: "LocalDate", required: true }),
      amountYen: t.int({ required: true, description: "0〜99999999" }),
      category: t.field({ type: ExpenseCategoryEnum, required: true }),
      catIds: t.idList({ description: CAT_IDS_DESCRIPTION }),
      hospitalVisitIds: t.idList({
        description: HOSPITAL_VISIT_IDS_DESCRIPTION,
      }),
      memo: t.string({ description: "500 文字以内" }),
      mediaAssetIds: t.idList(MEDIA_ASSET_IDS_INPUT),
    }),
  });
  const UpdateExpenseInput = builder.inputType("UpdateExpenseInput", {
    description:
      "省略した項目は変えない。null を指定すると空にする（空にできる項目だけ）",
    fields: (t) => ({
      spentDate: t.field({ type: "LocalDate" }),
      amountYen: t.int({ description: "0〜99999999" }),
      category: t.field({
        type: ExpenseCategoryEnum,
        description: "HOSPITAL 以外にすると、通院の記録との紐付けが外れる",
      }),
      catIds: t.idList({
        description: `${CAT_IDS_DESCRIPTION}。指定すると置き換える`,
      }),
      hospitalVisitIds: t.idList({
        description: `${HOSPITAL_VISIT_IDS_DESCRIPTION}。指定すると置き換える`,
      }),
      memo: t.string({ description: "500 文字以内" }),
      mediaAssetIds: t.idList(MEDIA_ASSET_IDS_INPUT),
    }),
  });
  const SaveExpensePayload = defineSavePayload(
    builder,
    "Expense",
    expenseRef(builder),
    { hasMedia: true },
  );

  builder.mutationFields((t) => ({
    createExpense: t.field({
      type: SaveExpensePayload,
      directives: { api: {} },
      description: "家の支出の記録を追加する",
      args: { input: t.arg({ type: CreateExpenseInput, required: true }) },
      resolve: async (_root, { input }, ctx) => {
        const { householdId, mediaAssetIds, ...values } = input;
        const household = await requireHousehold(ctx, householdId);
        const data = parseExpenseInput(values);
        await requireSelectableCats(ctx, data.catIds);
        const id = requireSaved(
          await createExpense(household.id, data, ctx.actor, ctx.env.DB),
        );
        return toResult(ctx, id, mediaAssetIds);
      },
    }),
    updateExpense: t.field({
      type: SaveExpensePayload,
      directives: { api: {} },
      description: "支出の記録を編集する",
      args: {
        id: t.arg.id({ required: true }),
        input: t.arg({ type: UpdateExpenseInput, required: true }),
      },
      resolve: async (_root, { id, input }, ctx) => {
        const current = await requireExpense(ctx, id);
        const [catIds = [], hospitalVisitIds = []] = await Promise.all([
          catIdsLoader(ctx, null).load(id),
          hospitalVisitIdsLoader(ctx, null).load(id),
        ]);
        const { mediaAssetIds, ...values } = input;
        const data = parseExpenseInput(
          values,
          toExpenseFormValues(current, { catIds, hospitalVisitIds }),
        );
        await requireSelectableCats(ctx, data.catIds, catIds);
        requireSaved(
          await updateExpense(
            current.householdId,
            id,
            data,
            ctx.actor,
            ctx.env.DB,
          ),
        );
        return toResult(ctx, id, mediaAssetIds);
      },
    }),
    deleteExpense: t.id({
      description:
        "支出の記録を削除し、その ID を返す。紐付いた通院の記録は残る",
      args: { id: t.arg.id({ required: true }) },
      resolve: async (_root, { id }, ctx) => {
        const { householdId } = await requireExpense(ctx, id);
        const deleted = await deleteExpense(
          householdId,
          id,
          ctx.actor,
          ctx.env.DB,
        );
        if (!deleted) {
          throw notFoundError("支出記録");
        }
        return id;
      },
    }),
  }));
}

function groupByMonth(totals: MonthlyExpenseTotal[]): ExpenseMonth[] {
  const byMonth = Map.groupBy(totals, ({ year, month }) => `${year}-${month}`);
  return [...byMonth.values()].map((totals) => ({
    year: totals[0].year,
    month: totals[0].month,
    totals,
  }));
}

function parseExpenseInput(
  values: {
    category?: ExpenseCategory | null;
    catIds?: readonly string[] | null;
    hospitalVisitIds?: readonly string[] | null;
  },
  base?: Parameters<typeof parseGraphqlInput>[2],
): z.output<typeof expenseFormSchema> {
  // 紐付けは、null でも空の配列でも、すべて外す
  const { catIds, hospitalVisitIds } = values;
  return parseGraphqlInput(
    expenseFormSchema,
    {
      ...values,
      catIds: catIds === null ? [] : catIds,
      hospitalVisitIds: hospitalVisitIds === null ? [] : hospitalVisitIds,
    },
    base,
  );
}

async function requireSelectableCats(
  { user, env }: GraphqlContext,
  catIds: readonly string[],
  currentCatIds?: readonly string[],
): Promise<void> {
  const fieldErrors = await findMemorialCatErrors(
    user.id,
    catIds,
    currentCatIds,
    env.DB,
  );
  if (fieldErrors) {
    throw invalidInputError(fieldErrors);
  }
}

/** 保存した支出の ID を返す。保存できなければ、画面と同じ文言のエラーにする */
function requireSaved(saved: SaveExpenseResult): string {
  if ("id" in saved) {
    return saved.id;
  }
  throw "fieldErrors" in saved
    ? invalidInputError(saved.fieldErrors)
    : notFoundError("支出記録");
}

/** 保存した支出を読み直し、添付を反映した結果を返す */
async function toResult(
  ctx: GraphqlContext,
  id: string,
  mediaAssetIds: readonly string[] | null | undefined,
): Promise<SaveResult<ExpenseRecord>> {
  const mediaError = await saveInputMedia(
    ctx,
    EXPENSE_MEDIA_TYPE,
    id,
    mediaAssetIds,
  );
  return { item: await requireExpense(ctx, id), mediaError };
}
