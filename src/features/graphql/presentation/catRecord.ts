import type { InputObjectRef, ObjectRef } from "@pothos/core";
import type { z } from "zod";
import type { DateRange } from "@/db/dateRange";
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
import type { GraphqlBuilder } from "./builder";
import type { GraphqlContext } from "./context";
import { dateRangeArgs, toDateRange } from "./dateRange";
import {
  invalidInputError,
  memorialCatError,
  notFoundError,
  parseGraphqlInput,
} from "./errors";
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
  /** 見つからないときのエラーで使う名前。省略すると「記録」 */
  notFoundLabel?: string;
  /** 猫の記録を ID で 1 件読む。別の猫の記録・見つからなければ null */
  get: (catId: string, id: string, d1: D1Database) => Promise<Row | null>;
};

type RecordConnectionDefinition<Row> = Pick<
  CatRecordDefinition<Row>,
  "name" | "label" | "type"
> & {
  /** 一覧を並べるのに使う日時 */
  occurredAt: (record: Row) => Date;
} & RecordConnectionReads<Row>;

type RecordConnectionReads<Row> = {
  /** 記録を、属するもの（猫・薬など）ごとに 1 ページずつ読む（`selectRecordPages`） */
  listPages: (
    ownerIds: readonly string[],
    page: RecordPageRequest,
    d1: D1Database,
  ) => Promise<Map<string, RecordPage<Row>>>;
  /** 属するものごとの記録の件数（`countRecords`） */
  count: (
    ownerIds: readonly string[],
    d1: D1Database,
    range?: DateRange,
  ) => Promise<Map<string, number>>;
};

type CatRecordItemDefinition<Row> = CatRecordDefinition<Row> & {
  /** 削除の説明。省略すると「<label>を削除し、その ID を返す」 */
  deleteDescription?: string;
  /** 猫の記録を削除する。見つからなければ false */
  remove: (
    catId: string,
    id: string,
    actor: RecordActor,
    d1: D1Database,
  ) => Promise<boolean>;
};

/**
 * 猫の記録の一覧（`Cat.<名前>s`）・1 件の読み取り（`<名前>`）・削除（`delete<名前>`）を足す。
 * 一覧は新しい順で、カーソルでページに分ける
 */
export function defineCatRecord<Row extends { id: string }>(
  builder: GraphqlBuilder,
  definition: RecordConnectionDefinition<Row> & CatRecordItemDefinition<Row>,
) {
  defineRecordConnection(
    builder,
    catRef(builder),
    `${lowerFirst(definition.name)}s`,
    definition,
  );
  defineCatRecordItem(builder, definition);
}

/**
 * `parent`（猫・薬など）の項目 `field` に、属する記録の一覧を足す。新しい順で、カーソルでページに分ける。
 * `parent` は、猫を参照できることを確かめたものだけを渡すこと
 */
export function defineRecordConnection<
  Row extends { id: string },
  Parent extends { id: string },
>(
  builder: GraphqlBuilder,
  parent: ObjectRef<SchemaTypes, Parent>,
  field: string,
  definition: RecordConnectionDefinition<Row>,
) {
  const { name, label, type, occurredAt } = definition;
  defineRecordConnectionField(builder, parent, field, {
    ...definition,
    connection: defineConnectionType(builder, name, type, occurredAt),
    description: `${label}。新しい順`,
  });
}

/**
 * `defineRecordConnection` のうち、項目だけを足す。同じ記録の一覧を、いくつかの型（家と猫など）に足すときに、
 * `defineConnectionType` で 1 回だけ作った型を渡して使う。`filtersByDate` を true にすると、期間でも絞れる
 */
export function defineRecordConnectionField<
  Row extends { id: string },
  Parent extends { id: string },
>(
  builder: GraphqlBuilder,
  parent: ObjectRef<SchemaTypes, Parent>,
  field: string,
  {
    connection,
    description,
    listPages,
    count,
    filtersByDate = false,
  }: RecordConnectionReads<Row> & {
    connection: ReturnType<typeof defineConnectionType<Row>>;
    description: string;
    filtersByDate?: boolean;
  },
) {
  const pagesLoader = graphqlLoader((ownerIds, page: RecordPageRequest, ctx) =>
    listPages(ownerIds, page, ctx.env.DB),
  );
  const countLoader = graphqlLoader(
    (ownerIds, range: DateRange | undefined, ctx) =>
      count(ownerIds, ctx.env.DB, range),
  );

  builder.objectField(withoutShape(parent), field, (t) =>
    t.field({
      type: connection,
      description,
      args: {
        ...connectionArgs(builder),
        ...(filtersByDate ? dateRangeArgs(builder) : {}),
      },
      complexity: connectionComplexity,
      resolve: async ({ id }, args, ctx) => {
        const range = filtersByDate ? toDateRange(args) : undefined;
        const page = await pagesLoader(ctx, {
          ...toRecordPageRequest(args),
          range,
        }).load(id);
        if (!page) {
          throw new Error(`${field} のページを読めませんでした`);
        }
        return {
          ...page,
          countTotal: async () => (await countLoader(ctx, range).load(id)) ?? 0,
        };
      },
    }),
  );
}

/** 記録の 1 件の読み取り（`<名前>`）と削除（`delete<名前>`）を足す。どちらも猫の ID と記録の ID で決める */
export function defineCatRecordItem<Row extends { id: string }>(
  builder: GraphqlBuilder,
  definition: CatRecordItemDefinition<Row>,
) {
  const {
    name,
    label,
    type,
    remove,
    notFoundLabel = "記録",
    deleteDescription = `${label}を削除し、その ID を返す`,
  } = definition;

  builder.queryField(lowerFirst(name), (t) =>
    t.field({
      type: withoutShape(type),
      nullable: true,
      // 記録の一覧と同じく、外部接続の API でも読める
      directives: { api: {} },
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
      description: deleteDescription,
      args: {
        catId: t.arg.id({ required: true }),
        id: t.arg.id({ required: true }),
      },
      resolve: async (_root, { catId, id }, ctx) => {
        const cat = await requireWritableCat(ctx, catId);
        if (!(await remove(cat.id, id, ctx.actor, ctx.env.DB))) {
          throw notFoundError(notFoundLabel);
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
    d1: D1Database,
  ) => FormValues | Promise<FormValues>;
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
  /** 追加・編集を、外部接続の API にも公開する（`./externalSchema.ts`） */
  api?: boolean;
};

/** 作成・編集の入力。`mediaAssetIds` のほかは、画面のフォームと同じ名前の項目にする */
type CatRecordInput = { mediaAssetIds?: string[] | null };

/**
 * 記録の追加（`create<名前>`）と編集（`update<名前>`）を足す。入力は画面のフォームと同じスキーマで確かめ、
 * 保存した記録を `Save<名前>Payload` で返す。ほかの書き込みの結果にも使えるよう、その型の目印を返す。
 *
 * `create`・`update` は、紐付けた記録が見つからないときなど、項目のエラーを `invalidInputError` で投げてよい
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
  const directives = definition.api ? { api: {} } : undefined;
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
      directives,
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
          ctx.actor,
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
      directives,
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
          await toFormValues(current, values, ctx.env.DB),
        );
        if (!(await update(cat, id, data, ctx.actor, ctx.env.DB))) {
          throw notFoundError(definition.notFoundLabel ?? "記録");
        }
        return toResult(ctx, cat, id, input);
      },
    }),
  );

  return payload;
}

/**
 * application の保存の結果から、保存した記録の ID を取り出す。関連する記録が見つからないなど、入力の項目が
 * もとの失敗は、その項目のエラーにする。記録が見つからない・猫がメモリーへ移されていれば null
 */
export function savedRecordId(
  saved: { id: string } | { error: string; field?: string } | null,
): string | null {
  if (!saved) {
    return null;
  }
  if ("id" in saved) {
    return saved.id;
  }
  if (saved.field) {
    throw invalidInputError({ [saved.field]: [saved.error] });
  }
  return null;
}

/** 猫の記録を 1 件読む。書き込みの直後に、ほかの人が削除していれば「見つからない」にする */
async function requireRecord<Row>(
  { get, notFoundLabel = "記録" }: CatRecordDefinition<Row>,
  { env }: GraphqlContext,
  cat: Cat,
  id: string,
): Promise<Row> {
  const record = await get(cat.id, id, env.DB);
  if (!record) {
    throw notFoundError(notFoundLabel);
  }
  return record;
}

/*
 * 記録ごとに違う型（`Row`・入力など）のままでは、Pothos がリゾルバーの引数と結果の型を決められないため、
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
