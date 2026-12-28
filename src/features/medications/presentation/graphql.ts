import type { Medication } from "@/db/schema";
import { catRef } from "@/features/cats/presentation/graphql";
import { requireWritableCat } from "@/features/cats/presentation/graphqlAccess";
import {
  type GraphqlBuilder,
  graphqlObjectRef,
} from "@/features/graphql/presentation/builder";
import {
  defineCatRecordItem,
  defineCatRecordSave,
  savedRecordId,
} from "@/features/graphql/presentation/catRecord";
import type { GraphqlContext } from "@/features/graphql/presentation/context";
import { notFoundError } from "@/features/graphql/presentation/errors";
import { graphqlLoader } from "@/features/graphql/presentation/loader";
import {
  MEDIA_ASSET_IDS_INPUT,
  recordMediaField,
} from "@/features/media/presentation/graphql";
import {
  loadRecordContributions,
  recordContributionsRef,
} from "@/features/record-contributors/presentation/graphql";
import { splitDateTimeUtc } from "@/features/shared/datetime";
import { userActor } from "@/features/shared/recordActor";
import {
  loadSymptom,
  symptomRef,
} from "@/features/symptoms/presentation/graphql";
import {
  createMedication,
  deleteMedication,
  setMedicationArchived,
  updateMedication,
} from "../application/mutations";
import {
  getMedicationToday,
  isMedicationEnded,
  isMedicationInHistory,
  partitionMedications,
} from "../domain/history";
import { MEDICATION_MEDIA_TYPE } from "../domain/media";
import { medicationFormSchema } from "../domain/schema";
import {
  getMedicationForCat,
  listMedicationsByCatIds,
  listMedicationsByIds,
} from "../infrastructure/queries";
import { toMedicationFormValues } from "./formValues";

/** 服薬予定。猫を参照できることを確かめたものだけを返す */
export const medicationRef = graphqlObjectRef<Medication>("Medication");

const catMedicationsLoader = graphqlLoader<Medication[]>(
  (catIds, _args, { env }) => listMedicationsByCatIds(catIds, env.DB),
);

const medicationLoader = graphqlLoader<Medication>((ids, _args, { env }) =>
  listMedicationsByIds(ids, env.DB),
);

/** 投薬実績の服薬予定を読む。猫を参照できることを確かめた記録が持つ ID だけを渡すこと。削除されていれば null */
export async function loadMedication(
  ctx: GraphqlContext,
  id: string,
): Promise<Medication | null> {
  return (await medicationLoader(ctx, null).load(id)) ?? null;
}

/** 1 匹の服薬予定の数の目安（クエリの上限を数えるのに使う） */
const TYPICAL_MEDICATIONS = 10;

const NOT_FOUND_LABEL = "服薬予定";

const DOSE_AMOUNT_DESCRIPTION = "1 回量（「1錠」など）。50 文字以内";
const DOSES_PER_DAY_DESCRIPTION = "1 日あたりの回数。1 以上";
const END_DATE_DESCRIPTION =
  "終了予定日。null なら終了未定。この日を過ぎると、自動で服薬歴になる";
const SYMPTOM_ID_DESCRIPTION = "関連する症状の記録。同じ猫のものに限る";
const HOSPITAL_VISIT_ID_DESCRIPTION = "処方元の通院の記録。同じ猫のものに限る";

export function defineMedicationGraphql(builder: GraphqlBuilder) {
  builder.objectType(medicationRef(builder), {
    description: "服薬予定。飲ませた記録は doses（投薬実績）",
    fields: (t) => ({
      id: t.exposeID("id"),
      catId: t.exposeID("catId"),
      name: t.exposeString("name", { description: "薬名" }),
      doseAmount: t.exposeString("doseAmount", { description: "1 回量" }),
      dosesPerDay: t.exposeInt("dosesPerDay", {
        description: "1 日あたりの回数",
      }),
      startDate: t.expose("startDate", {
        type: "LocalDate",
        description: "服用開始日",
      }),
      endDate: t.expose("endDate", {
        type: "LocalDate",
        nullable: true,
        description: "終了予定日。null なら終了未定",
      }),
      archivedDate: t.field({
        type: "LocalDate",
        nullable: true,
        description: "手動で服薬歴に移した日",
        resolve: ({ archivedAt }) =>
          archivedAt && splitDateTimeUtc(archivedAt).date,
      }),
      isEnded: t.boolean({
        description:
          "終了予定日を過ぎた。true なら、手動で移していなくても服薬歴になり、終了予定日を変えるまで服薬予定に戻せない",
        resolve: (medication) =>
          isMedicationEnded(medication, getMedicationToday()),
      }),
      isInHistory: t.boolean({
        description:
          "服薬歴に入っている（手動で移した、または終了予定日を過ぎた）",
        resolve: (medication) =>
          isMedicationInHistory(medication, getMedicationToday()),
      }),
      symptomId: t.exposeID("symptomId", { nullable: true }),
      symptom: t.field({
        type: symptomRef(builder),
        nullable: true,
        description: "関連する症状の記録",
        resolve: ({ symptomId }, _args, ctx) => loadSymptom(ctx, symptomId),
      }),
      hospitalVisitId: t.exposeID("hospitalVisitId", {
        nullable: true,
        description: "処方元の通院の記録",
      }),
      media: t.field(recordMediaField(builder, MEDICATION_MEDIA_TYPE)),
      createdAt: t.expose("createdAt", { type: "DateTime" }),
      updatedAt: t.expose("updatedAt", { type: "DateTime" }),
      contributions: t.field({
        type: recordContributionsRef(builder),
        resolve: ({ id }, _args, ctx) =>
          loadRecordContributions(ctx, "medication", id),
      }),
    }),
  });

  builder.objectField(catRef(builder), "medications", (t) =>
    t.field({
      type: [medicationRef(builder)],
      description: "服用中の服薬予定。服用開始日の新しい順",
      args: {
        isInHistory: t.arg.boolean({
          required: true,
          defaultValue: false,
          description:
            "true にすると、服薬歴を、服薬歴に移った日の新しい順に返す",
        }),
      },
      complexity: { field: 1, multiplier: TYPICAL_MEDICATIONS },
      resolve: async (cat, { isInHistory }, ctx) => {
        const medications =
          (await catMedicationsLoader(ctx, null).load(cat.id)) ?? [];
        const { current, history } = partitionMedications(
          medications,
          getMedicationToday(),
        );
        return isInHistory ? history : current;
      },
    }),
  );

  const definition = {
    name: "Medication",
    label: "服薬予定",
    notFoundLabel: NOT_FOUND_LABEL,
    type: medicationRef(builder),
    get: getMedicationForCat,
  };
  defineCatRecordItem(builder, { ...definition, remove: deleteMedication });

  const CreateMedicationInput = builder.inputType("CreateMedicationInput", {
    fields: (t) => ({
      name: t.string({ required: true, description: "薬名。100 文字以内" }),
      doseAmount: t.string({
        required: true,
        description: DOSE_AMOUNT_DESCRIPTION,
      }),
      dosesPerDay: t.int({
        required: true,
        description: DOSES_PER_DAY_DESCRIPTION,
      }),
      startDate: t.field({
        type: "LocalDate",
        required: true,
        description: "服用開始日",
      }),
      endDate: t.field({
        type: "LocalDate",
        description: END_DATE_DESCRIPTION,
      }),
      symptomId: t.id({ description: SYMPTOM_ID_DESCRIPTION }),
      hospitalVisitId: t.id({ description: HOSPITAL_VISIT_ID_DESCRIPTION }),
      mediaAssetIds: t.idList(MEDIA_ASSET_IDS_INPUT),
    }),
  });
  const UpdateMedicationInput = builder.inputType("UpdateMedicationInput", {
    description:
      "省略した項目は変えない。null を指定すると空にする（空にできる項目だけ）",
    fields: (t) => ({
      name: t.string({ description: "薬名。100 文字以内" }),
      doseAmount: t.string({ description: DOSE_AMOUNT_DESCRIPTION }),
      dosesPerDay: t.int({ description: DOSES_PER_DAY_DESCRIPTION }),
      startDate: t.field({ type: "LocalDate", description: "服用開始日" }),
      endDate: t.field({
        type: "LocalDate",
        description: END_DATE_DESCRIPTION,
      }),
      symptomId: t.id({ description: SYMPTOM_ID_DESCRIPTION }),
      hospitalVisitId: t.id({ description: HOSPITAL_VISIT_ID_DESCRIPTION }),
      mediaAssetIds: t.idList(MEDIA_ASSET_IDS_INPUT),
    }),
  });
  const SaveMedicationPayload = defineCatRecordSave(
    builder,
    {
      ...definition,
      schema: medicationFormSchema,
      toFormValues: toMedicationFormValues,
      create: async ({ id: catId }, ...args) =>
        savedRecordId(await createMedication(catId, ...args)),
      update: async ({ id: catId }, ...args) =>
        savedRecordId(await updateMedication(catId, ...args)) !== null,
      mediaType: MEDICATION_MEDIA_TYPE,
    },
    { create: CreateMedicationInput, update: UpdateMedicationInput },
  );

  builder.mutationFields((t) => ({
    archiveMedication: t.field({
      type: SaveMedicationPayload,
      description:
        "終了予定日を待たずに、服薬予定を服薬歴に移す。もう移してあれば、何もせずに成功する",
      args: {
        catId: t.arg.id({ required: true }),
        id: t.arg.id({ required: true }),
      },
      resolve: async (_root, { catId, id }, ctx) => ({
        item: await setArchived(ctx, catId, id, true),
      }),
    }),
    restoreMedication: t.field({
      type: SaveMedicationPayload,
      description:
        "手動で服薬歴に移した服薬予定を、服薬予定に戻す。終了予定日を過ぎたものは、戻しても服薬歴に入ったままになる（isEnded）",
      args: {
        catId: t.arg.id({ required: true }),
        id: t.arg.id({ required: true }),
      },
      resolve: async (_root, { catId, id }, ctx) => ({
        item: await setArchived(ctx, catId, id, false),
      }),
    }),
  }));
}

/** 服薬歴への移動・取り消しをし、変えた後の服薬予定を返す。もうその状態なら、変えずに返す */
async function setArchived(
  ctx: GraphqlContext,
  catId: string,
  id: string,
  archived: boolean,
): Promise<Medication> {
  const cat = await requireWritableCat(ctx, catId);
  const medication = await requireMedication(ctx, cat.id, id);
  if ((medication.archivedAt !== null) === archived) {
    return medication;
  }
  await setMedicationArchived(
    cat.id,
    id,
    archived,
    userActor(ctx.user),
    ctx.env.DB,
  );
  return requireMedication(ctx, cat.id, id);
}

async function requireMedication(
  { env }: GraphqlContext,
  catId: string,
  id: string,
): Promise<Medication> {
  const medication = await getMedicationForCat(catId, id, env.DB);
  if (!medication) {
    throw notFoundError(NOT_FOUND_LABEL);
  }
  return medication;
}
