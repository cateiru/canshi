import {
  createVomitRecord,
  deleteVomitRecord,
  updateVomitRecord,
} from "@/application/vomit-records/mutations";
import type { VomitRecord } from "@/db/schema";
import { VOMIT_RECORD_MEDIA_TYPE } from "@/domain/vomit-records/media";
import { vomitRecordFormSchema } from "@/domain/vomit-records/schema";
import {
  type GraphqlBuilder,
  graphqlObjectRef,
} from "@/features/graphql/presentation/builder";
import {
  defineCatRecord,
  defineCatRecordSave,
} from "@/features/graphql/presentation/catRecord";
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
  countVomitRecords,
  getVomitRecordForCat,
  listVomitRecordPages,
} from "@/infrastructure/vomit-records/queries";
import { toVomitRecordFormValues } from "./formValues";

/** 嘔吐の記録。猫を参照できることを確かめた記録だけを返す */
export const vomitRecordRef = graphqlObjectRef<VomitRecord>("VomitRecord");

export function defineVomitRecordGraphql(builder: GraphqlBuilder) {
  builder.objectType(vomitRecordRef(builder), {
    description: "嘔吐の記録",
    fields: (t) => ({
      id: t.exposeID("id"),
      catId: t.exposeID("catId"),
      occurredDate: t.field({
        type: "LocalDate",
        description: "記録日",
        resolve: ({ occurredAt }) => splitDateTimeUtc(occurredAt).date,
      }),
      occurredTime: t.field({
        type: "LocalTime",
        description: "記録時刻",
        resolve: ({ occurredAt }) => splitDateTimeUtc(occurredAt).time,
      }),
      amount: t.exposeString("amount", { nullable: true, description: "量" }),
      color: t.exposeString("color", { nullable: true, description: "色" }),
      hasBlood: t.exposeBoolean("hasBlood", {
        description: "血が混じっていた",
      }),
      hasForeignObject: t.exposeBoolean("hasForeignObject", {
        description: "異物が混じっていた",
      }),
      appetiteNote: t.exposeString("appetiteNote", {
        nullable: true,
        description: "食欲のメモ",
      }),
      energyNote: t.exposeString("energyNote", {
        nullable: true,
        description: "元気のメモ",
      }),
      memo: t.exposeString("memo", { nullable: true, description: "備考" }),
      media: t.field(recordMediaField(builder, VOMIT_RECORD_MEDIA_TYPE)),
      createdAt: t.expose("createdAt", { type: "DateTime" }),
      updatedAt: t.expose("updatedAt", { type: "DateTime" }),
      contributions: t.field({
        type: recordContributionsRef(builder),
        resolve: ({ id }, _args, ctx) =>
          loadRecordContributions(ctx, "vomit_record", id),
      }),
    }),
  });

  const definition = {
    name: "VomitRecord",
    label: "嘔吐の記録",
    type: vomitRecordRef(builder),
    get: getVomitRecordForCat,
  };
  defineCatRecord(builder, {
    ...definition,
    occurredAt: ({ occurredAt }) => occurredAt,
    listPages: listVomitRecordPages,
    count: countVomitRecords,
    remove: deleteVomitRecord,
  });

  const CreateVomitRecordInput = builder.inputType("CreateVomitRecordInput", {
    fields: (t) => ({
      occurredDate: t.field({ type: "LocalDate", required: true }),
      occurredTime: t.field({ type: "LocalTime", required: true }),
      amount: t.string({ description: "50 文字以内" }),
      color: t.string({ description: "50 文字以内" }),
      hasBlood: t.boolean({ required: true, defaultValue: false }),
      hasForeignObject: t.boolean({ required: true, defaultValue: false }),
      appetiteNote: t.string({ description: "200 文字以内" }),
      energyNote: t.string({ description: "200 文字以内" }),
      memo: t.string({ description: "500 文字以内" }),
      mediaAssetIds: t.idList(MEDIA_ASSET_IDS_INPUT),
    }),
  });
  const UpdateVomitRecordInput = builder.inputType("UpdateVomitRecordInput", {
    description:
      "省略した項目は変えない。null を指定すると空にする（空にできる項目だけ）",
    fields: (t) => ({
      occurredDate: t.field({ type: "LocalDate" }),
      occurredTime: t.field({ type: "LocalTime" }),
      amount: t.string({ description: "50 文字以内" }),
      color: t.string({ description: "50 文字以内" }),
      hasBlood: t.boolean(),
      hasForeignObject: t.boolean(),
      appetiteNote: t.string({ description: "200 文字以内" }),
      energyNote: t.string({ description: "200 文字以内" }),
      memo: t.string({ description: "500 文字以内" }),
      mediaAssetIds: t.idList(MEDIA_ASSET_IDS_INPUT),
    }),
  });
  defineCatRecordSave(
    builder,
    {
      ...definition,
      api: true,
      schema: vomitRecordFormSchema,
      toFormValues: toVomitRecordFormValues,
      create: ({ id: catId }, ...args) => createVomitRecord(catId, ...args),
      update: ({ id: catId }, ...args) => updateVomitRecord(catId, ...args),
      mediaType: VOMIT_RECORD_MEDIA_TYPE,
    },
    { create: CreateVomitRecordInput, update: UpdateVomitRecordInput },
  );
}
