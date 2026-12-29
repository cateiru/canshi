import {
  createSymptom,
  deleteSymptom,
  updateSymptom,
} from "@/application/symptoms/mutations";
import { type Symptom, symptoms } from "@/db/schema";
import { SYMPTOM_MEDIA_TYPE } from "@/domain/symptoms/media";
import { symptomFormSchema } from "@/domain/symptoms/schema";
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
import { graphqlEnumValues } from "@/features/graphql/presentation/enumValues";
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
import {
  countSymptoms,
  getSymptomForCat,
  listSymptomPages,
  listSymptomsByIds,
} from "@/infrastructure/symptoms/queries";
import { toSymptomFormValues } from "./formValues";

/** 症状の記録。猫を参照できることを確かめた記録だけを返す */
export const symptomRef = graphqlObjectRef<Symptom>("Symptom");

const symptomLoader = graphqlLoader<Symptom>((ids, _args, { env }) =>
  listSymptomsByIds(ids, env.DB),
);

/**
 * 薬・通院の記録に紐付いた症状を読む。削除されていれば null。
 * ID は、参照できることを確かめた記録が持つものだけを渡すこと
 */
export async function loadSymptom(
  ctx: GraphqlContext,
  id: string | null,
): Promise<Symptom | null> {
  return id == null
    ? null
    : ((await symptomLoader(ctx, null).load(id)) ?? null);
}

const HOSPITAL_VISIT_ID_DESCRIPTION = "関連する通院の記録。同じ猫のものに限る";

export function defineSymptomGraphql(builder: GraphqlBuilder) {
  const SymptomStatusEnum = builder.enumType("SymptomStatus", {
    description: "状態。ONGOING=継続中、IMPROVING=改善、RESOLVED=解消",
    values: graphqlEnumValues(symptoms.status.enumValues),
  });

  builder.objectType(symptomRef(builder), {
    description: "症状の記録",
    fields: (t) => ({
      id: t.exposeID("id"),
      catId: t.exposeID("catId"),
      symptomType: t.exposeString("symptomType", {
        description: "症状の種類",
      }),
      onsetDate: t.field({
        type: "LocalDate",
        description: "発症日",
        resolve: ({ onsetAt }) => splitDateTimeUtc(onsetAt).date,
      }),
      onsetTime: t.field({
        type: "LocalTime",
        description: "発症時刻",
        resolve: ({ onsetAt }) => splitDateTimeUtc(onsetAt).time,
      }),
      status: t.expose("status", { type: SymptomStatusEnum }),
      frequencyOrSeverity: t.exposeString("frequencyOrSeverity", {
        nullable: true,
        description: "回数・程度",
      }),
      appetiteNote: t.exposeString("appetiteNote", {
        nullable: true,
        description: "食欲のメモ",
      }),
      energyNote: t.exposeString("energyNote", {
        nullable: true,
        description: "元気のメモ",
      }),
      hospitalVisitId: t.exposeID("hospitalVisitId", {
        nullable: true,
        description: "関連する通院の記録",
      }),
      memo: t.exposeString("memo", { nullable: true, description: "備考" }),
      media: t.field(recordMediaField(builder, SYMPTOM_MEDIA_TYPE)),
      createdAt: t.expose("createdAt", { type: "DateTime" }),
      updatedAt: t.expose("updatedAt", { type: "DateTime" }),
      contributions: t.field({
        type: recordContributionsRef(builder),
        resolve: ({ id }, _args, ctx) =>
          loadRecordContributions(ctx, "symptom", id),
      }),
    }),
  });

  const definition = {
    name: "Symptom",
    label: "症状の記録",
    type: symptomRef(builder),
    get: getSymptomForCat,
  };
  defineCatRecord(builder, {
    ...definition,
    occurredAt: ({ onsetAt }) => onsetAt,
    listPages: listSymptomPages,
    count: countSymptoms,
    remove: deleteSymptom,
  });

  const CreateSymptomInput = builder.inputType("CreateSymptomInput", {
    fields: (t) => ({
      symptomType: t.string({ required: true, description: "100 文字以内" }),
      onsetDate: t.field({ type: "LocalDate", required: true }),
      onsetTime: t.field({ type: "LocalTime", required: true }),
      status: t.field({ type: SymptomStatusEnum, required: true }),
      frequencyOrSeverity: t.string({ description: "100 文字以内" }),
      appetiteNote: t.string({ description: "200 文字以内" }),
      energyNote: t.string({ description: "200 文字以内" }),
      hospitalVisitId: t.id({ description: HOSPITAL_VISIT_ID_DESCRIPTION }),
      memo: t.string({ description: "500 文字以内" }),
      mediaAssetIds: t.idList(MEDIA_ASSET_IDS_INPUT),
    }),
  });
  const UpdateSymptomInput = builder.inputType("UpdateSymptomInput", {
    description:
      "省略した項目は変えない。null を指定すると空にする（空にできる項目だけ）",
    fields: (t) => ({
      symptomType: t.string({ description: "100 文字以内" }),
      onsetDate: t.field({ type: "LocalDate" }),
      onsetTime: t.field({ type: "LocalTime" }),
      status: t.field({ type: SymptomStatusEnum }),
      frequencyOrSeverity: t.string({ description: "100 文字以内" }),
      appetiteNote: t.string({ description: "200 文字以内" }),
      energyNote: t.string({ description: "200 文字以内" }),
      hospitalVisitId: t.id({ description: HOSPITAL_VISIT_ID_DESCRIPTION }),
      memo: t.string({ description: "500 文字以内" }),
      mediaAssetIds: t.idList(MEDIA_ASSET_IDS_INPUT),
    }),
  });
  defineCatRecordSave(
    builder,
    {
      ...definition,
      api: true,
      schema: symptomFormSchema,
      toFormValues: toSymptomFormValues,
      create: async ({ id: catId }, ...args) =>
        savedRecordId(await createSymptom(catId, ...args)),
      update: async ({ id: catId }, ...args) =>
        savedRecordId(await updateSymptom(catId, ...args)) !== null,
      mediaType: SYMPTOM_MEDIA_TYPE,
    },
    { create: CreateSymptomInput, update: UpdateSymptomInput },
  );
}
