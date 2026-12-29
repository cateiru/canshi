import { z } from "zod";
import {
  createMemoRecord,
  deleteMemoRecord,
  updateMemoRecord,
} from "@/application/memo-records/mutations";
import type { RecordPageRequest } from "@/db/recordPages";
import type { MemoRecord } from "@/db/schema";
import type { MemoLabelView } from "@/domain/entity/memoLabel";
import { MEMO_RECORD_MEDIA_TYPE } from "@/domain/memo-records/media";
import { memoRecordFormSchema } from "@/domain/memo-records/schema";
import { catRef } from "@/features/cats/presentation/graphql";
import {
  type FormValues,
  toCheckboxValue,
} from "@/features/external-access/presentation/operations/formValues";
import {
  type GraphqlBuilder,
  graphqlObjectRef,
} from "@/features/graphql/presentation/builder";
import {
  defineCatRecordItem,
  defineCatRecordSave,
} from "@/features/graphql/presentation/catRecord";
import { graphqlLoader } from "@/features/graphql/presentation/loader";
import {
  connectionArgs,
  connectionComplexity,
  defineConnectionType,
  toRecordPageRequest,
} from "@/features/graphql/presentation/pagination";
import {
  MEDIA_ASSET_IDS_INPUT,
  recordMediaField,
} from "@/features/media/presentation/graphql";
import {
  loadRecordContributions,
  recordContributionsRef,
} from "@/features/record-contributors/presentation/graphql";
import { JST_OFFSET_MS, splitDateTimeUtc } from "@/features/shared/datetime";
import { listMemoLabelsByRecordIds } from "@/infrastructure/memo-records/labelQueries";
import {
  countMemoRecords,
  getMemoRecordForCat,
  listMemoRecordPages,
} from "@/infrastructure/memo-records/queries";
import { toMemoRecordFormValues } from "./formValues";
import { memoLabelRef } from "./labelGraphql";

/** メモ。猫を参照できることを確かめたものだけを返す */
export const memoRecordRef = graphqlObjectRef<MemoRecord>("MemoRecord");

const pagesLoader = graphqlLoader(
  (
    catIds,
    { labelId, ...page }: RecordPageRequest & { labelId: string | null },
    { env },
  ) => listMemoRecordPages(catIds, page, { labelId }, env.DB),
);

const countLoader = graphqlLoader(
  (catIds, filter: { labelId: string | null }, { env }) =>
    countMemoRecords(catIds, filter, env.DB),
);

const recordLabelsLoader = graphqlLoader<MemoLabelView[]>(
  (recordIds, _args, { env }) =>
    listMemoLabelsByRecordIds([...recordIds], env.DB),
);

/** 一覧を並べる日時（`memoRecordSortedAt` と同じ） */
function sortedAtOf({ recordedAt, createdAt }: MemoRecord): Date {
  return recordedAt ?? new Date(createdAt.getTime() + JST_OFFSET_MS);
}

/**
 * 画面のフォームのスキーマに合わせる。画面の「日付を残す」（`hasDate`）は、日付・時刻のどちらかが
 * あるかで決める。片方しかなければ、足りないほうのエラーになる
 */
const recordInputSchema = z.preprocess((input) => {
  const values = input as FormValues;
  const labels = (values.labels || []) as { id?: string | null }[];
  const { recordedDate, recordedTime } = values;
  return {
    ...values,
    hasDate: toCheckboxValue(Boolean(recordedDate || recordedTime)),
    // スキーマは、日付を残さないときも、日付・時刻の項目があることを求める
    recordedDate,
    recordedTime,
    labels: labels.map((label) => ({ ...label, id: label.id ?? null })),
  };
}, memoRecordFormSchema);

const DATE_DESCRIPTION = "日付を残すときだけ指定する。recordedTime も要る";
const CONTENT_DESCRIPTION = "2000 文字以内";

export function defineMemoRecordGraphql(builder: GraphqlBuilder) {
  builder.objectType(memoRecordRef(builder), {
    description: "メモ",
    fields: (t) => ({
      id: t.exposeID("id"),
      catId: t.exposeID("catId"),
      recordedDate: t.field({
        type: "LocalDate",
        nullable: true,
        description:
          "メモに残した日付。日付を残さないメモは null で、タイムラインには出ない",
        resolve: ({ recordedAt }) =>
          recordedAt && splitDateTimeUtc(recordedAt).date,
      }),
      recordedTime: t.field({
        type: "LocalTime",
        nullable: true,
        description: "メモに残した時刻。日付を残さないメモは null",
        resolve: ({ recordedAt }) =>
          recordedAt && splitDateTimeUtc(recordedAt).time,
      }),
      content: t.exposeString("content", { description: "メモの本文" }),
      labels: t.field({
        type: [memoLabelRef(builder)],
        description: "付いているラベル。ラベルを作った順",
        resolve: async ({ id }, _args, ctx) =>
          (await recordLabelsLoader(ctx, null).load(id)) ?? [],
      }),
      media: t.field(recordMediaField(builder, MEMO_RECORD_MEDIA_TYPE)),
      createdAt: t.expose("createdAt", { type: "DateTime" }),
      updatedAt: t.expose("updatedAt", { type: "DateTime" }),
      contributions: t.field({
        type: recordContributionsRef(builder),
        resolve: ({ id }, _args, ctx) =>
          loadRecordContributions(ctx, "memo_record", id),
      }),
    }),
  });

  const definition = {
    name: "MemoRecord",
    label: "メモ",
    type: memoRecordRef(builder),
    get: getMemoRecordForCat,
  };
  const MemoRecordConnection = defineConnectionType(
    builder,
    definition.name,
    definition.type,
    sortedAtOf,
  );
  builder.objectField(catRef(builder), "memoRecords", (t) =>
    t.field({
      type: MemoRecordConnection,
      description:
        "メモ。新しい順。日付を残さないメモは、作成した日時の位置に並べる",
      args: {
        ...connectionArgs(builder),
        labelId: t.arg.id({
          description: "このラベルが付いたメモだけに絞る",
        }),
      },
      complexity: connectionComplexity,
      resolve: async ({ id }, args, ctx) => {
        const labelId = args.labelId ?? null;
        const page = await pagesLoader(ctx, {
          ...toRecordPageRequest(args),
          labelId,
        }).load(id);
        if (!page) {
          throw new Error("メモのページを読めませんでした");
        }
        return {
          ...page,
          countTotal: async () =>
            (await countLoader(ctx, { labelId }).load(id)) ?? 0,
        };
      },
    }),
  );
  defineCatRecordItem(builder, { ...definition, remove: deleteMemoRecord });

  const MemoRecordLabelInput = builder.inputType("MemoRecordLabelInput", {
    description: "メモに付けるラベル",
    fields: (t) => ({
      id: t.id({
        description:
          "すでにあるラベルの ID。新しいラベルを付けるときは省略する。編集している間に削除されていれば、name のラベルを付ける",
      }),
      name: t.string({
        required: true,
        description:
          "ラベルの名前。30 文字以内。id を省略すると、家にあれば同じ名前のラベルを付け、なければ作って付ける",
      }),
    }),
  });
  const CreateMemoRecordInput = builder.inputType("CreateMemoRecordInput", {
    fields: (t) => ({
      recordedDate: t.field({
        type: "LocalDate",
        description: DATE_DESCRIPTION,
      }),
      recordedTime: t.field({ type: "LocalTime" }),
      content: t.string({ required: true, description: CONTENT_DESCRIPTION }),
      labels: t.field({
        type: [MemoRecordLabelInput],
        description: "付けるラベル。20 個まで",
      }),
      mediaAssetIds: t.idList(MEDIA_ASSET_IDS_INPUT),
    }),
  });
  const UpdateMemoRecordInput = builder.inputType("UpdateMemoRecordInput", {
    description:
      "省略した項目は変えない。null を指定すると空にする（空にできる項目だけ）",
    fields: (t) => ({
      recordedDate: t.field({
        type: "LocalDate",
        description:
          "null にすると、日付を残さないメモになる（時刻も空になる）。日付を残さないメモに日付を残すときは、recordedTime も要る",
      }),
      recordedTime: t.field({ type: "LocalTime" }),
      content: t.string({ description: CONTENT_DESCRIPTION }),
      labels: t.field({
        type: [MemoRecordLabelInput],
        description:
          "付けるラベル。20 個まで。指定すると、すべてのラベルを付け直す",
      }),
      mediaAssetIds: t.idList(MEDIA_ASSET_IDS_INPUT),
    }),
  });
  defineCatRecordSave(
    builder,
    {
      ...definition,
      api: true,
      schema: recordInputSchema,
      toFormValues: async (record, { recordedDate }, d1) => ({
        ...toMemoRecordFormValues(record),
        ...(recordedDate === null ? { recordedTime: undefined } : {}),
        labels: (await listMemoLabelsByRecordIds([record.id], d1)).get(
          record.id,
        ),
      }),
      async create({ id, householdId }, data, actor, d1) {
        const saved = await createMemoRecord(
          // 参照できる猫は、家に所属している（`getCatForUser` 参照）
          { id, householdId: householdId as string },
          data,
          actor,
          d1,
        );
        return "id" in saved ? saved.id : null;
      },
      async update({ id: catId, householdId }, id, data, actor, d1) {
        const saved = await updateMemoRecord(
          { id: catId, householdId: householdId as string },
          id,
          data,
          actor,
          d1,
        );
        return "id" in saved;
      },
      mediaType: MEMO_RECORD_MEDIA_TYPE,
    },
    { create: CreateMemoRecordInput, update: UpdateMemoRecordInput },
  );
}
