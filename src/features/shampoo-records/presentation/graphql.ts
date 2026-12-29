import {
  createShampooRecord,
  deleteShampooRecord,
  updateShampooRecord,
} from "@/application/shampoo-records/mutations";
import type { ShampooRecord } from "@/db/schema";
import { shampooRecordFormSchema } from "@/domain/shampoo-records/schema";
import {
  type GraphqlBuilder,
  graphqlObjectRef,
} from "@/features/graphql/presentation/builder";
import {
  defineCatRecord,
  defineCatRecordSave,
} from "@/features/graphql/presentation/catRecord";
import {
  loadRecordContributions,
  recordContributionsRef,
} from "@/features/record-contributors/presentation/graphql";
import { splitDateTimeUtc } from "@/features/shared/datetime";
import {
  countShampooRecords,
  getShampooRecordForCat,
  listShampooRecordPages,
} from "@/infrastructure/shampoo-records/queries";
import { toShampooRecordFormValues } from "./formValues";

/** シャンプーの記録。猫を参照できることを確かめた記録だけを返す */
export const shampooRecordRef =
  graphqlObjectRef<ShampooRecord>("ShampooRecord");

export function defineShampooRecordGraphql(builder: GraphqlBuilder) {
  builder.objectType(shampooRecordRef(builder), {
    description: "シャンプーの記録",
    fields: (t) => ({
      id: t.exposeID("id"),
      catId: t.exposeID("catId"),
      performedDate: t.field({
        type: "LocalDate",
        description: "実施日",
        resolve: ({ performedAt }) => splitDateTimeUtc(performedAt).date,
      }),
      performedTime: t.field({
        type: "LocalTime",
        description: "実施時刻",
        resolve: ({ performedAt }) => splitDateTimeUtc(performedAt).time,
      }),
      memo: t.exposeString("memo", { nullable: true, description: "備考" }),
      createdAt: t.expose("createdAt", { type: "DateTime" }),
      updatedAt: t.expose("updatedAt", { type: "DateTime" }),
      contributions: t.field({
        type: recordContributionsRef(builder),
        resolve: ({ id }, _args, ctx) =>
          loadRecordContributions(ctx, "shampoo_record", id),
      }),
    }),
  });

  const definition = {
    name: "ShampooRecord",
    label: "シャンプーの記録",
    type: shampooRecordRef(builder),
    get: getShampooRecordForCat,
  };
  defineCatRecord(builder, {
    ...definition,
    occurredAt: ({ performedAt }) => performedAt,
    listPages: listShampooRecordPages,
    count: countShampooRecords,
    remove: deleteShampooRecord,
  });

  const CreateShampooRecordInput = builder.inputType(
    "CreateShampooRecordInput",
    {
      fields: (t) => ({
        performedDate: t.field({ type: "LocalDate", required: true }),
        performedTime: t.field({ type: "LocalTime", required: true }),
        memo: t.string({ description: "500 文字以内" }),
      }),
    },
  );
  const UpdateShampooRecordInput = builder.inputType(
    "UpdateShampooRecordInput",
    {
      description:
        "省略した項目は変えない。null を指定すると空にする（空にできる項目だけ）",
      fields: (t) => ({
        performedDate: t.field({ type: "LocalDate" }),
        performedTime: t.field({ type: "LocalTime" }),
        memo: t.string({ description: "500 文字以内" }),
      }),
    },
  );
  defineCatRecordSave(
    builder,
    {
      ...definition,
      api: true,
      schema: shampooRecordFormSchema,
      toFormValues: toShampooRecordFormValues,
      create: ({ id: catId }, ...args) => createShampooRecord(catId, ...args),
      update: ({ id: catId }, ...args) => updateShampooRecord(catId, ...args),
    },
    { create: CreateShampooRecordInput, update: UpdateShampooRecordInput },
  );
}
