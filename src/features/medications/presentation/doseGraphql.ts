import { z } from "zod";
import {
  createMedicationDose,
  deleteMedicationDose,
  updateMedicationDose,
} from "@/application/medications/doseMutations";
import type { MedicationDose, RecordActor } from "@/db/schema";
import { medicationDoseFormSchema } from "@/domain/medications/doseSchema";
import {
  type GraphqlBuilder,
  graphqlObjectRef,
} from "@/features/graphql/presentation/builder";
import {
  defineCatRecordItem,
  defineCatRecordSave,
  defineRecordConnection,
} from "@/features/graphql/presentation/catRecord";
import { invalidInputError } from "@/features/graphql/presentation/errors";
import {
  loadRecordContributions,
  recordContributionsRef,
} from "@/features/record-contributors/presentation/graphql";
import { splitDateTimeUtc } from "@/features/shared/datetime";
import {
  countMedicationDoses,
  getMedicationDoseForCat,
  listMedicationDosePages,
} from "@/infrastructure/medications/doseQueries";
import { toMedicationDoseFormValues } from "./formValues";
import { loadMedication, medicationRef } from "./graphql";

/** 投薬実績。猫を参照できることを確かめたものだけを返す */
export const medicationDoseRef =
  graphqlObjectRef<MedicationDose>("MedicationDose");

const doseInputSchema = medicationDoseFormSchema.extend({
  medicationId: z.string(),
});

/** 服薬予定ごとの投薬実績（飲ませた・飲ませられなかった記録） */
export function defineMedicationDoseGraphql(builder: GraphqlBuilder) {
  builder.objectType(medicationDoseRef(builder), {
    description: "投薬実績",
    fields: (t) => ({
      id: t.exposeID("id"),
      catId: t.exposeID("catId"),
      medicationId: t.exposeID("medicationId", { description: "服薬予定" }),
      medication: t.field({
        type: medicationRef(builder),
        nullable: true,
        description: "服薬予定。削除されていれば null",
        resolve: ({ medicationId }, _args, ctx) =>
          loadMedication(ctx, medicationId),
      }),
      occurredDate: t.field({
        type: "LocalDate",
        description: "投薬日",
        resolve: ({ occurredAt }) => splitDateTimeUtc(occurredAt).date,
      }),
      occurredTime: t.field({
        type: "LocalTime",
        description: "投薬時刻",
        resolve: ({ occurredAt }) => splitDateTimeUtc(occurredAt).time,
      }),
      wasAdministered: t.exposeBoolean("wasAdministered", {
        description: "投薬できた",
      }),
      memo: t.exposeString("memo", { nullable: true, description: "備考" }),
      createdAt: t.expose("createdAt", { type: "DateTime" }),
      updatedAt: t.expose("updatedAt", { type: "DateTime" }),
      contributions: t.field({
        type: recordContributionsRef(builder),
        resolve: ({ id }, _args, ctx) =>
          loadRecordContributions(ctx, "medication_dose", id),
      }),
    }),
  });

  const definition = {
    name: "MedicationDose",
    label: "投薬実績",
    notFoundLabel: "投薬実績",
    type: medicationDoseRef(builder),
    get: getMedicationDoseForCat,
  };
  defineRecordConnection(builder, medicationRef(builder), "doses", {
    ...definition,
    occurredAt: ({ occurredAt }) => occurredAt,
    listPages: listMedicationDosePages,
    count: countMedicationDoses,
  });
  defineCatRecordItem(builder, { ...definition, remove: removeDose });

  const CreateMedicationDoseInput = builder.inputType(
    "CreateMedicationDoseInput",
    {
      fields: (t) => ({
        medicationId: t.id({
          required: true,
          description: "服薬予定。追加した後は変えられない",
        }),
        occurredDate: t.field({ type: "LocalDate", required: true }),
        occurredTime: t.field({ type: "LocalTime", required: true }),
        wasAdministered: t.boolean({ required: true, defaultValue: true }),
        memo: t.string({ description: "500 文字以内" }),
      }),
    },
  );
  const UpdateMedicationDoseInput = builder.inputType(
    "UpdateMedicationDoseInput",
    {
      description:
        "省略した項目は変えない。null を指定すると空にする（空にできる項目だけ）",
      fields: (t) => ({
        occurredDate: t.field({ type: "LocalDate" }),
        occurredTime: t.field({ type: "LocalTime" }),
        wasAdministered: t.boolean(),
        memo: t.string({ description: "500 文字以内" }),
      }),
    },
  );
  defineCatRecordSave(
    builder,
    {
      ...definition,
      api: true,
      schema: doseInputSchema,
      toFormValues: (dose) => ({
        ...toMedicationDoseFormValues(dose),
        medicationId: dose.medicationId,
      }),
      async create({ id: catId }, { medicationId, ...data }, actor, d1) {
        const id = await createMedicationDose(
          catId,
          medicationId,
          data,
          actor,
          d1,
        );
        if (!id) {
          throw invalidInputError({
            medicationId: ["服薬予定が見つかりませんでした"],
          });
        }
        return id;
      },
      update: ({ id: catId }, id, { medicationId, ...data }, actor, d1) =>
        updateMedicationDose(catId, medicationId, id, data, actor, d1),
    },
    { create: CreateMedicationDoseInput, update: UpdateMedicationDoseInput },
  );
}

async function removeDose(
  catId: string,
  id: string,
  actor: RecordActor,
  d1: D1Database,
): Promise<boolean> {
  const dose = await getMedicationDoseForCat(catId, id, d1);
  return (
    dose !== null &&
    (await deleteMedicationDose(catId, dose.medicationId, id, actor, d1))
  );
}
