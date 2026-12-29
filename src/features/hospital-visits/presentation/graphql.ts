import {
  createHospitalVisit,
  deleteHospitalVisit,
  updateHospitalVisit,
} from "@/application/hospital-visits/mutations";
import type { HospitalVisit, Medication } from "@/db/schema";
import { HOSPITAL_VISIT_MEDIA_TYPE } from "@/domain/hospital-visits/media";
import { isNeuterVisitReason } from "@/domain/hospital-visits/neuterVisit";
import { hospitalVisitFormSchema } from "@/domain/hospital-visits/schema";
import { catRef, loadCats } from "@/features/cats/presentation/graphql";
import {
  type GraphqlBuilder,
  graphqlObjectRef,
} from "@/features/graphql/presentation/builder";
import {
  defineCatRecord,
  defineCatRecordSave,
  savedRecordId,
} from "@/features/graphql/presentation/catRecord";
import type { GraphqlContext } from "@/features/graphql/presentation/context";
import {
  dateRangeArgs,
  TYPICAL_CHART_POINTS,
  toDateRange,
} from "@/features/graphql/presentation/dateRange";
import { notFoundError } from "@/features/graphql/presentation/errors";
import { graphqlLoader } from "@/features/graphql/presentation/loader";
import {
  MEDIA_ASSET_IDS_INPUT,
  recordMediaField,
} from "@/features/media/presentation/graphql";
import { medicationRef } from "@/features/medications/presentation/graphql";
import {
  loadRecordContributions,
  recordContributionsRef,
} from "@/features/record-contributors/presentation/graphql";
import { splitDateTimeUtc } from "@/features/shared/datetime";
import {
  loadSymptom,
  symptomRef,
} from "@/features/symptoms/presentation/graphql";
import {
  countHospitalVisits,
  getHospitalVisitForCat,
  getHospitalVisitWithExpenseAmountForCat,
  listHospitalVisitPages,
  listHospitalVisitsByIds,
  listHospitalVisitTimes,
} from "@/infrastructure/hospital-visits/queries";
import { listMedicationsByHospitalVisitIds } from "@/infrastructure/medications/queries";
import {
  type HospitalVisitCalendarDatum,
  toHospitalVisitCalendarData,
} from "./chart";
import { toHospitalVisitFormValues } from "./formValues";

/** 通院の記録。猫を参照できることを確かめた記録だけを返す */
export const hospitalVisitRef =
  graphqlObjectRef<HospitalVisit>("HospitalVisit");

const calendarDayRef = graphqlObjectRef<HospitalVisitCalendarDatum>(
  "HospitalVisitCalendarDay",
);

const hospitalVisitLoader = graphqlLoader<HospitalVisit>(
  (ids, _args, { user, env }) => listHospitalVisitsByIds(user.id, ids, env.DB),
);

/** 症状・薬・支出の記録に紐付いた通院の記録を読む。削除されていれば null */
export async function loadHospitalVisit(
  ctx: GraphqlContext,
  id: string | null,
): Promise<HospitalVisit | null> {
  return id == null
    ? null
    : ((await hospitalVisitLoader(ctx, null).load(id)) ?? null);
}

const visitMedicationsLoader = graphqlLoader<Medication[]>(
  (visitIds, _args, { env }) =>
    listMedicationsByHospitalVisitIds(visitIds, env.DB),
);

const visitTimesLoader = graphqlLoader<
  Pick<HospitalVisit, "visitedAt">[],
  ReturnType<typeof toDateRange>
>((catIds, range, { env }) => listHospitalVisitTimes(catIds, range, env.DB));

/** 1 回の通院で処方される薬の数の目安（クエリの上限を数えるのに使う） */
const TYPICAL_PRESCRIPTIONS = 3;

const SYMPTOM_ID_DESCRIPTION = "関連する症状の記録。同じ猫のものに限る";
const NEXT_VISIT_DESCRIPTION =
  "次回の受診予定。日付と時刻は、両方を指定するか、両方を空にする";

export function defineHospitalVisitGraphql(builder: GraphqlBuilder) {
  builder.objectType(hospitalVisitRef(builder), {
    description: "通院の記録",
    fields: (t) => ({
      id: t.exposeID("id"),
      catId: t.exposeID("catId"),
      cat: t.field({
        type: catRef(builder),
        description:
          "通院したねこ。支出に紐付く通院のように、ほかのねこの記録も並べるときに使う",
        resolve: async ({ catId }, _args, ctx) => {
          const [cat] = await loadCats(ctx, [catId]);
          if (!cat) {
            throw notFoundError("ねこ");
          }
          return cat;
        },
      }),
      visitedDate: t.field({
        type: "LocalDate",
        description: "受診日",
        resolve: ({ visitedAt }) => splitDateTimeUtc(visitedAt).date,
      }),
      visitedTime: t.field({
        type: "LocalTime",
        description: "受診時刻",
        resolve: ({ visitedAt }) => splitDateTimeUtc(visitedAt).time,
      }),
      reason: t.exposeString("reason", { description: "受診理由" }),
      isNeuterVisit: t.boolean({
        description:
          "受診理由が、避妊・去勢手術を表しているか。追加した後に、ねこの避妊・去勢を「済」にするか（markCatNeutered）を聞くのに使う",
        resolve: ({ reason }) => isNeuterVisitReason(reason),
      }),
      diagnosis: t.exposeString("diagnosis", {
        nullable: true,
        description: "診断・所見",
      }),
      examinationResults: t.exposeString("examinationResults", {
        nullable: true,
        description: "検査と結果",
      }),
      treatment: t.exposeString("treatment", {
        nullable: true,
        description: "注射・処置",
      }),
      nextVisitDate: t.field({
        type: "LocalDate",
        nullable: true,
        description: "次回受診予定日",
        resolve: ({ nextVisitAt }) =>
          nextVisitAt && splitDateTimeUtc(nextVisitAt).date,
      }),
      nextVisitTime: t.field({
        type: "LocalTime",
        nullable: true,
        description: "次回受診予定時刻",
        resolve: ({ nextVisitAt }) =>
          nextVisitAt && splitDateTimeUtc(nextVisitAt).time,
      }),
      memo: t.exposeString("memo", { nullable: true, description: "備考" }),
      symptomId: t.exposeID("symptomId", { nullable: true }),
      symptom: t.field({
        type: symptomRef(builder),
        nullable: true,
        description: "関連する症状の記録",
        resolve: ({ symptomId }, _args, ctx) => loadSymptom(ctx, symptomId),
      }),
      medications: t.field({
        type: [medicationRef(builder)],
        description: "この通院で処方された薬。服用開始日の新しい順",
        complexity: { field: 1, multiplier: TYPICAL_PRESCRIPTIONS },
        resolve: async ({ id }, _args, ctx) =>
          (await visitMedicationsLoader(ctx, null).load(id)) ?? [],
      }),
      media: t.field(recordMediaField(builder, HOSPITAL_VISIT_MEDIA_TYPE)),
      createdAt: t.expose("createdAt", { type: "DateTime" }),
      updatedAt: t.expose("updatedAt", { type: "DateTime" }),
      contributions: t.field({
        type: recordContributionsRef(builder),
        resolve: ({ id }, _args, ctx) =>
          loadRecordContributions(ctx, "hospital_visit", id),
      }),
    }),
  });

  // 症状・薬から、紐付いた通院の記録を読む
  builder.objectField(symptomRef(builder), "hospitalVisit", (t) =>
    t.field({
      type: hospitalVisitRef(builder),
      nullable: true,
      description: "関連する通院の記録",
      resolve: ({ hospitalVisitId }, _args, ctx) =>
        loadHospitalVisit(ctx, hospitalVisitId),
    }),
  );
  builder.objectField(medicationRef(builder), "hospitalVisit", (t) =>
    t.field({
      type: hospitalVisitRef(builder),
      nullable: true,
      description: "処方元の通院の記録",
      resolve: ({ hospitalVisitId }, _args, ctx) =>
        loadHospitalVisit(ctx, hospitalVisitId),
    }),
  );

  const definition = {
    name: "HospitalVisit",
    label: "通院の記録",
    notFoundLabel: "通院記録",
    type: hospitalVisitRef(builder),
    get: getHospitalVisitForCat,
  };
  defineCatRecord(builder, {
    ...definition,
    occurredAt: ({ visitedAt }) => visitedAt,
    listPages: listHospitalVisitPages,
    count: countHospitalVisits,
    remove: deleteHospitalVisit,
  });

  // 通院のカレンダー。一覧とは別に、期間内の日をすべて返す
  builder.objectType(calendarDayRef(builder), {
    description: "通院した日と、その日の回数",
    fields: (t) => ({
      date: t.expose("day", { type: "LocalDate" }),
      count: t.exposeInt("value", { description: "通院の回数" }),
    }),
  });
  builder.objectField(catRef(builder), "hospitalVisitCalendar", (t) =>
    t.field({
      type: [calendarDayRef(builder)],
      description: "通院のカレンダー。期間内の通院した日だけを古い順に返す",
      args: dateRangeArgs(builder),
      complexity: { field: 1, multiplier: TYPICAL_CHART_POINTS },
      resolve: async (cat, args, ctx) =>
        toHospitalVisitCalendarData(
          (await visitTimesLoader(ctx, toDateRange(args)).load(cat.id)) ?? [],
        ),
    }),
  );

  const CreateHospitalVisitInput = builder.inputType(
    "CreateHospitalVisitInput",
    {
      fields: (t) => ({
        visitedDate: t.field({ type: "LocalDate", required: true }),
        visitedTime: t.field({ type: "LocalTime", required: true }),
        reason: t.string({
          required: true,
          description: "受診理由。200 文字以内",
        }),
        symptomId: t.id({ description: SYMPTOM_ID_DESCRIPTION }),
        diagnosis: t.string({ description: "500 文字以内" }),
        examinationResults: t.string({ description: "500 文字以内" }),
        treatment: t.string({ description: "500 文字以内" }),
        expenseAmountYen: t.int({
          description:
            "病院代（円）。指定すると、同じ日のカテゴリ「病院」の支出の記録を一緒に作る",
        }),
        linkExpenseRecordId: t.id({
          description:
            "病院代を指定せずに、もうある支出の記録（受診日と同じ日の、カテゴリ「病院」のもの）と紐付けるときの ID",
        }),
        nextVisitDate: t.field({
          type: "LocalDate",
          description: NEXT_VISIT_DESCRIPTION,
        }),
        nextVisitTime: t.field({
          type: "LocalTime",
          description: NEXT_VISIT_DESCRIPTION,
        }),
        memo: t.string({ description: "500 文字以内" }),
        mediaAssetIds: t.idList(MEDIA_ASSET_IDS_INPUT),
      }),
    },
  );
  const UpdateHospitalVisitInput = builder.inputType(
    "UpdateHospitalVisitInput",
    {
      description:
        "省略した項目は変えない。null を指定すると空にする（空にできる項目だけ）",
      fields: (t) => ({
        visitedDate: t.field({ type: "LocalDate" }),
        visitedTime: t.field({ type: "LocalTime" }),
        reason: t.string({ description: "受診理由。200 文字以内" }),
        symptomId: t.id({ description: SYMPTOM_ID_DESCRIPTION }),
        diagnosis: t.string({ description: "500 文字以内" }),
        examinationResults: t.string({ description: "500 文字以内" }),
        treatment: t.string({ description: "500 文字以内" }),
        expenseAmountYen: t.int({
          description:
            "病院代（円）。支出の記録の金額も変わる。null を指定すると、その支出の記録を削除する（ほかの通院と共有していれば、紐付けだけを外す）",
        }),
        nextVisitDate: t.field({
          type: "LocalDate",
          description: NEXT_VISIT_DESCRIPTION,
        }),
        nextVisitTime: t.field({
          type: "LocalTime",
          description: NEXT_VISIT_DESCRIPTION,
        }),
        memo: t.string({ description: "500 文字以内" }),
        mediaAssetIds: t.idList(MEDIA_ASSET_IDS_INPUT),
      }),
    },
  );
  defineCatRecordSave(
    builder,
    {
      ...definition,
      api: true,
      schema: hospitalVisitFormSchema,
      toFormValues: async (visit, _input, d1) => {
        const current = await getHospitalVisitWithExpenseAmountForCat(
          visit.catId,
          visit.id,
          d1,
        );
        return toHospitalVisitFormValues(
          visit,
          current?.expenseAmountYen ?? null,
        );
      },
      create: async (cat, ...args) =>
        savedRecordId(await createHospitalVisit(toVisitedCat(cat), ...args)),
      update: async (cat, ...args) =>
        savedRecordId(await updateHospitalVisit(toVisitedCat(cat), ...args)) !==
        null,
      mediaType: HOSPITAL_VISIT_MEDIA_TYPE,
    },
    { create: CreateHospitalVisitInput, update: UpdateHospitalVisitInput },
  );
}

/** ログイン中のユーザーが参照できる猫は、家に所属している（`getCatForUser` 参照） */
function toVisitedCat({
  id,
  householdId,
}: {
  id: string;
  householdId: string | null;
}) {
  return { id, householdId: householdId as string };
}
