import type { InputObjectRef, ObjectRef } from "@pothos/core";
import type { z } from "zod";
import type { RecordPage, RecordPageRequest } from "@/db/recordPages";
import type { Cat, RecordActor } from "@/db/schema";
import { catRef } from "@/features/cats/presentation/graphql";
import {
  requireCat,
  requireWritableCat,
} from "@/features/cats/presentation/graphqlAccess";
import type { FormValues } from "@/features/external-access/presentation/operations/formValues";
import type { MediaRecordType } from "@/features/media/domain/recordTypes";
import { saveInputMedia } from "@/features/media/presentation/graphql";
import { userActor } from "@/features/shared/recordActor";
import type { GraphqlBuilder } from "./builder";
import type { GraphqlContext } from "./context";
import { memorialCatError, notFoundError, parseGraphqlInput } from "./errors";
import { graphqlLoader } from "./loader";
import {
  connectionArgs,
  connectionComplexity,
  defineConnectionType,
  toRecordPageRequest,
} from "./pagination";
import { defineSavePayload, type SaveResult } from "./savePayload";

/*
 * 猫に属する記録（うんち・体重など）の、どれも同じ部分。記録ごとの型と入力の項目は、機能ごとの
 * `graphql.ts` に書く。猫を参照できるか・書き込めるかは、ここで確かめる
 */

type SchemaTypes = GraphqlBuilder["$inferSchemaTypes"];

type CatRecordDefinition<Row> = {
  /** 型の名前（`PoopRecord` など）。項目・書き込みの名前にも使う（`poopRecord`・`createPoopRecord`） */
  name: string;
  /** 説明に使う名前（「うんちの記録」など） */
  label: string;
  type: ObjectRef<SchemaTypes, Row>;
  /** 猫の記録を ID で 1 件読む。別の猫の記録・見つからなければ null */
  get: (catId: string, id: string, d1: D1Database) => Promise<Row | null>;
};

type CatRecordListDefinition<Row> = CatRecordDefinition<Row> & {
  /** 一覧を並べるのに使う日時 */
  occurredAt: (record: Row) => Date;
  /** 複数の猫の記録を、猫ごとに 1 ページずつ読む（`selectRecordPages`） */
  listPages: (
    catIds: readonly string[],
    page: RecordPageRequest,
    d1: D1Database,
  ) => Promise<Map<string, RecordPage<Row>>>;
  /** 複数の猫の記録の件数（`countRecords`） */
  count: (
    catIds: readonly string[],
    d1: D1Database,
  ) => Promise<Map<string, number>>;
  /** 猫の記録を削除する。見つからなければ false */
  remove: (
    catId: string,
    id: string,
    actor: RecordActor,
    d1: D1Database,
  ) => Promise<boolean>;
};

/**
 * 記録の一覧（`Cat.<名前>s`）・1 件の読み取り（`<名前>`）・削除（`delete<名前>`）を足す。
 * 一覧は新しい順で、カーソルでページに分ける
 */
export function defineCatRecord<Row extends { id: string }>(
  builder: GraphqlBuilder,
  definition: CatRecordListDefinition<Row>,
) {
  const { name, label, type, occurredAt, listPages, count, remove } =
    definition;
  const fieldName = lowerFirst(name);
  const pagesLoader = graphqlLoader((catIds, page: RecordPageRequest, ctx) =>
    listPages(catIds, page, ctx.env.DB),
  );
  const countLoader = graphqlLoader((catIds, _args: null, ctx) =>
    count(catIds, ctx.env.DB),
  );
  const connection = defineConnectionType(builder, name, type, occurredAt);

  builder.objectField(catRef(builder), `${fieldName}s`, (t) =>
    t.field({
      type: connection,
      description: `${label}。新しい順`,
      args: connectionArgs(builder),
      complexity: connectionComplexity,
      resolve: async (cat, args, ctx) => {
        const page = await pagesLoader(ctx, toRecordPageRequest(args)).load(
          cat.id,
        );
        if (!page) {
          throw new Error(`${label}のページを読めませんでした`);
        }
        return {
          ...page,
          countTotal: async () =>
            (await countLoader(ctx, null).load(cat.id)) ?? 0,
        };
      },
    }),
  );

  builder.queryField(fieldName, (t) =>
    t.field({
      type: withoutShape(type),
      nullable: true,
      description: `${label} 1 件。見つからなければ NOT_FOUND`,
      args: {
        catId: t.arg.id({ required: true }),
        id: t.arg.id({ required: true }),
      },
      resolve: async (_root, { catId, id }, ctx) =>
        requireRecord(definition, ctx, await requireCat(ctx, catId), id),
    }),
  );

  builder.mutationField(`delete${name}`, (t) =>
    t.id({
      description: `${label}を削除し、その ID を返す`,
      args: {
        catId: t.arg.id({ required: true }),
        id: t.arg.id({ required: true }),
      },
      resolve: async (_root, { catId, id }, ctx) => {
        const cat = await requireWritableCat(ctx, catId);
        if (!(await remove(cat.id, id, userActor(ctx.user), ctx.env.DB))) {
          throw notFoundError("記録");
        }
        return id;
      },
    }),
  );
}

type CatRecordSaveDefinition<
  Row,
  Schema extends z.ZodType,
> = CatRecordDefinition<Row> & {
  /** 画面のフォームと同じスキーマ */
  schema: Schema;
  /**
   * 保存済みの記録をフォームの値にする。編集で省略された項目を、今の値のままにするのに使う。
   * 編集の入力（`input`）によって、今の値を引き継げない項目があれば、空にして返す
   */
  toFormValues: (
    record: Row,
    input: Readonly<Record<string, unknown>>,
  ) => FormValues;
  /** 記録を追加し、その ID を返す。猫がメモリーへ移されていれば null */
  create: (
    cat: Cat,
    data: z.output<Schema>,
    actor: RecordActor,
    d1: D1Database,
  ) => Promise<string | null>;
  /** 記録を更新する。見つからなければ false */
  update: (
    cat: Cat,
    id: string,
    data: z.output<Schema>,
    actor: RecordActor,
    d1: D1Database,
  ) => Promise<boolean>;
  /** 写真を持つ記録の種別。指定すると、入力の `mediaAssetIds` を添付に反映する */
  mediaType?: MediaRecordType;
};

/** 作成・編集の入力。`mediaAssetIds` のほかは、画面のフォームと同じ名前の項目にする */
type CatRecordInput = { mediaAssetIds?: string[] | null };

/**
 * 記録の追加（`create<名前>`）と編集（`update<名前>`）を足す。入力は画面のフォームと同じスキーマで確かめ、
 * 保存した記録を `Save<名前>Payload` で返す
 */
export function defineCatRecordSave<
  Row extends { id: string },
  Schema extends z.ZodType,
  CreateInput extends object,
  UpdateInput extends object,
>(
  builder: GraphqlBuilder,
  definition: CatRecordSaveDefinition<Row, Schema>,
  inputs: {
    create: InputObjectRef<SchemaTypes, CreateInput>;
    update: InputObjectRef<SchemaTypes, UpdateInput>;
  },
) {
  const { name, label, type, schema, toFormValues, create, update, mediaType } =
    definition;
  const payload = defineSavePayload(builder, name, type, {
    hasMedia: mediaType !== undefined,
  });

  /** 保存した記録を読み直し、添付を反映した結果を返す */
  async function toResult(
    ctx: GraphqlContext,
    cat: Cat,
    id: string,
    { mediaAssetIds }: CatRecordInput,
  ): Promise<SaveResult<Row>> {
    const mediaError =
      mediaType && (await saveInputMedia(ctx, mediaType, id, mediaAssetIds));
    return { item: await requireRecord(definition, ctx, cat, id), mediaError };
  }

  builder.mutationField(`create${name}`, (t) =>
    t.field({
      type: payload,
      description: `${label}を追加する`,
      args: {
        catId: t.arg.id({ required: true }),
        input: t.arg({ type: commonInput(inputs.create), required: true }),
      },
      resolve: async (_root, { catId, input }, ctx) => {
        const cat = await requireWritableCat(ctx, catId);
        const id = await create(
          cat,
          parseGraphqlInput(schema, withoutMedia(input)),
          userActor(ctx.user),
          ctx.env.DB,
        );
        // 確かめた後に、ほかの人が猫をメモリーへ移したとき
        if (id === null) {
          throw memorialCatError();
        }
        return toResult(ctx, cat, id, input);
      },
    }),
  );

  builder.mutationField(`update${name}`, (t) =>
    t.field({
      type: payload,
      description: `${label}を編集する`,
      args: {
        catId: t.arg.id({ required: true }),
        id: t.arg.id({ required: true }),
        input: t.arg({ type: commonInput(inputs.update), required: true }),
      },
      resolve: async (_root, { catId, id, input }, ctx) => {
        const cat = await requireWritableCat(ctx, catId);
        const current = await requireRecord(definition, ctx, cat, id);
        const values = withoutMedia(input);
        const data = parseGraphqlInput(
          schema,
          values,
          toFormValues(current, values),
        );
        if (!(await update(cat, id, data, userActor(ctx.user), ctx.env.DB))) {
          throw notFoundError("記録");
        }
        return toResult(ctx, cat, id, input);
      },
    }),
  );
}

/** 猫の記録を 1 件読む。書き込みの直後に、ほかの人が削除していれば「見つからない」にする */
async function requireRecord<Row>(
  { get }: CatRecordDefinition<Row>,
  { env }: GraphqlContext,
  cat: Cat,
  id: string,
): Promise<Row> {
  const record = await get(cat.id, id, env.DB);
  if (!record) {
    throw notFoundError("記録");
  }
  return record;
}

/*
 * 記録ごとに違う型（`Row`・入力）のままでは、Pothos がリゾルバーの引数と結果の型を決められないため、
 * どの記録にもある項目だけの型にする
 */

function withoutShape<Row extends { id: string }>(
  type: ObjectRef<SchemaTypes, Row>,
) {
  return type as unknown as ObjectRef<SchemaTypes, { id: string }>;
}

function commonInput<Input extends object>(
  type: InputObjectRef<SchemaTypes, Input>,
) {
  return type as unknown as InputObjectRef<SchemaTypes, CatRecordInput>;
}

function withoutMedia({ mediaAssetIds: _, ...values }: CatRecordInput) {
  return values;
}

function lowerFirst(name: string) {
  return name.charAt(0).toLowerCase() + name.slice(1);
}
