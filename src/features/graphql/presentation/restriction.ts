import SchemaBuilder, {
  BasePlugin,
  type PothosInputFieldConfig,
  type PothosOutputFieldConfig,
  type PothosOutputFieldType,
  type SchemaTypes,
} from "@pothos/core";
import {
  type GraphQLFieldResolver,
  type GraphQLObjectType,
  GraphQLSchema,
  isUnionType,
} from "graphql";
import type { GraphqlContext } from "./context";
import { notFoundError } from "./errors";

/*
 * 同じ定義から、一部の項目だけを公開するスキーマを作るしくみ（Pothos のプラグイン）。外部接続の API が使う。
 *
 * - 表（`SchemaRestriction`）に書いた型・項目だけを残す。書いていないものはスキーマに入らないため、
 *   画面のために足した型や、`fields` を並べた型に足した項目が、気づかないうちに公開されることはない
 * - 残した項目は、リゾルバーの前後に、表に書いた確認を挟む。リゾルバーは画面と同じものを使う
 */

type MaybePromise<Value> = Value | Promise<Value>;

export type FieldRequest<Parent = unknown, Args = unknown> = {
  parent: Parent;
  args: Args;
  ctx: GraphqlContext;
};

/** 公開する項目の決まり */
export type FieldRestriction = {
  /**
   * リゾルバーを呼ぶ前の確認。使わせないときは `AppGraphqlError` を投げる。
   * 引数を狭めるときは、狭めた引数を返す
   */
  check?: (
    request: FieldRequest<never, never>,
  ) => MaybePromise<object | undefined>;
  /** リゾルバーの結果を、応答にする前に変える */
  transform?: (result: never, request: FieldRequest<never, never>) => unknown;
  /** 画面では null にならない項目を、null にできるようにする */
  nullable?: true;
};

/** 公開する型の決まり */
export type TypeRestriction = {
  /** この値を返してよいか。返してはいけない値は、一覧からは除き、1 件なら null にする */
  isVisible?: (value: never, ctx: GraphqlContext) => MaybePromise<boolean>;
  /** 見つからないときの文言に使う名前。画面のリゾルバーと同じものにする */
  label?: string;
  /** 公開する項目。省略すると、`hiddenFields` を除いたすべての項目を公開する */
  fields?: Readonly<Record<string, FieldRestriction>>;
  /** `fields` を省略した型で、公開しない項目 */
  hiddenFields?: readonly string[];
};

export type SchemaRestriction = {
  /**
   * 公開する型（オブジェクト・union）。ここにない型を返す項目は公開しない。
   * union を公開するときは、含まれる型もすべて書く
   */
  types: Readonly<Record<string, TypeRestriction>>;
  /** 公開しない、入力の項目 */
  hiddenInputFields: Readonly<Record<string, readonly string[]>>;
  /** 入力の項目の説明のうち、公開するほうでは当てはまらないところを書き換える */
  describeInput?: (description: string) => string;
};

declare global {
  export namespace PothosSchemaTypes {
    export interface Plugins<Types extends SchemaTypes> {
      restriction: RestrictionPlugin<Types>;
    }
    export interface SchemaBuilderOptions<Types extends SchemaTypes> {
      restriction?: SchemaRestriction;
    }
  }
}

const OPEN: FieldRestriction = {};

export class RestrictionPlugin<
  Types extends SchemaTypes,
> extends BasePlugin<Types> {
  /** 表に書かれているのに、定義にまだ出てきていない項目。書き間違いを見つけるために数える */
  private readonly unseen = new Set(listNamedFields(this.restriction));

  private get restriction(): SchemaRestriction {
    const { restriction } = this.builder.options;
    if (!restriction) {
      throw new Error("公開する型・項目の表がありません");
    }
    return restriction;
  }

  override onOutputFieldConfig(
    config: PothosOutputFieldConfig<Types>,
  ): PothosOutputFieldConfig<Types> | null {
    this.unseen.delete(`${config.parentType}.${config.name}`);
    const field = this.fieldRestriction(config);
    if (!field || !this.isPublicType(config.type)) {
      return null;
    }
    return field.nullable
      ? { ...config, type: { ...config.type, nullable: true } }
      : config;
  }

  override onInputFieldConfig(
    config: PothosInputFieldConfig<Types>,
  ): PothosInputFieldConfig<Types> | null {
    this.unseen.delete(`${config.parentType}.${config.name}`);
    const { hiddenInputFields, describeInput } = this.restriction;
    if (
      config.kind === "InputObject" &&
      hiddenInputFields[config.parentType]?.includes(config.name)
    ) {
      return null;
    }
    return describeInput && config.description
      ? { ...config, description: describeInput(config.description) }
      : config;
  }

  override wrapResolve(
    resolver: GraphQLFieldResolver<unknown, Types["Context"], object>,
    config: PothosOutputFieldConfig<Types>,
  ): GraphQLFieldResolver<unknown, Types["Context"], object> {
    const { check, transform } = this.fieldRestriction(config) ?? OPEN;
    const type = this.typeRestriction(config.type);
    if (!check && !transform && !type?.isVisible) {
      return resolver;
    }
    const isRoot = config.kind === "Query" || config.kind === "Mutation";
    return async (parent, args, context, info) => {
      // builder の Context は、いつも GraphqlContext（`./builder.ts`）
      const ctx = context as unknown as GraphqlContext;
      const request = { parent, args, ctx } as FieldRequest<never, never>;
      const allowedArgs = (await check?.(request)) ?? args;
      const resolved = await resolver(parent, allowedArgs, context, info);
      const result = transform
        ? await transform(resolved as never, request)
        : resolved;
      if (result == null || !type?.isVisible) {
        return result;
      }
      if (config.type.kind === "List") {
        return filterVisible(result as unknown[], type.isVisible, ctx);
      }
      if (await type.isVisible(result as never, ctx)) {
        return result;
      }
      // 直接読むものは、存在しないときと同じエラーにする
      if (config.type.nullable && !isRoot) {
        return null;
      }
      throw notFoundError(type.label ?? "指定したもの");
    };
  }

  override afterBuild(schema: GraphQLSchema): GraphQLSchema {
    const unknownTypes = Object.keys(this.restriction.types).filter(
      (name) => !schema.getType(name),
    );
    if (unknownTypes.length > 0 || this.unseen.size > 0) {
      throw new Error(
        `公開する型・項目の表に、定義にないものがあります: ${[...unknownTypes, ...this.unseen].join(", ")}`,
      );
    }
    const hiddenMembers = this.listHiddenUnionMembers(schema);
    if (hiddenMembers.length > 0) {
      throw new Error(
        `公開する union に含まれる型が、表にありません: ${hiddenMembers.join(", ")}`,
      );
    }
    // Query・Mutation からたどれなくなった型を落とす
    return new GraphQLSchema({
      query: withFields(schema.getQueryType()),
      mutation: withFields(schema.getMutationType()),
      directives: schema.getDirectives(),
      extensions: schema.extensions,
    });
  }

  /** 公開する union に含まれるのに、表にない型。残すと、項目のない型になってスキーマ全体が使えなくなる */
  private listHiddenUnionMembers(schema: GraphQLSchema): string[] {
    const { types } = this.restriction;
    return Object.keys(types).flatMap((name) => {
      const type = schema.getType(name);
      return isUnionType(type)
        ? type
            .getTypes()
            .filter((member) => !types[member.name])
            .map((member) => `${name}.${member.name}`)
        : [];
    });
  }

  private fieldRestriction({
    parentType,
    name,
  }: PothosOutputFieldConfig<Types>): FieldRestriction | undefined {
    const type = this.restriction.types[parentType];
    if (!type || type.hiddenFields?.includes(name)) {
      return undefined;
    }
    return type.fields ? type.fields[name] : OPEN;
  }

  /** 文字列・数・enum のように、中に項目を持たない型は、いつでも公開してよい */
  private isPublicType(type: PothosOutputFieldType<Types>): boolean {
    if (type.kind === "List") {
      return this.isPublicType(type.type);
    }
    return (
      type.kind === "Scalar" ||
      type.kind === "Enum" ||
      this.typeRestriction(type) !== undefined
    );
  }

  private typeRestriction(
    type: PothosOutputFieldType<Types>,
  ): TypeRestriction | undefined {
    return type.kind === "List"
      ? this.typeRestriction(type.type)
      : this.restriction.types[this.buildCache.getTypeConfig(type.ref).name];
  }
}

/** 表の中で、名前を挙げている項目（`型.項目`） */
function listNamedFields({
  types,
  hiddenInputFields,
}: SchemaRestriction): string[] {
  return [
    ...Object.entries(types).flatMap(([type, { fields, hiddenFields }]) =>
      [...Object.keys(fields ?? {}), ...(hiddenFields ?? [])].map(
        (field) => `${type}.${field}`,
      ),
    ),
    ...Object.entries(hiddenInputFields).flatMap(([type, fields]) =>
      fields.map((field) => `${type}.${field}`),
    ),
  ];
}

/** 項目が 1 つも残らなかったルートの型は、スキーマに入れない（読み取りだけを公開するときの Mutation） */
function withFields(type: GraphQLObjectType | null | undefined) {
  return type && Object.keys(type.getFields()).length > 0 ? type : undefined;
}

async function filterVisible(
  values: readonly unknown[],
  isVisible: NonNullable<TypeRestriction["isVisible"]>,
  ctx: GraphqlContext,
): Promise<unknown[]> {
  const visible = await Promise.all(
    values.map((value) => isVisible(value as never, ctx)),
  );
  return values.filter((_, index) => visible[index]);
}

// 開発サーバーでは、このファイルを変えるたびに登録し直す
SchemaBuilder.allowPluginReRegistration = true;
SchemaBuilder.registerPlugin("restriction", RestrictionPlugin);
