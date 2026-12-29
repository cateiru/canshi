import SchemaBuilder, {
  BasePlugin,
  type PothosInputFieldConfig,
  type PothosOutputFieldConfig,
  type PothosOutputFieldType,
  type SchemaTypes,
} from "@pothos/core";
import { type GraphQLObjectType, GraphQLSchema, isUnionType } from "graphql";

/*
 * 同じ定義から、一部の項目だけを公開するスキーマを作るしくみ（Pothos のプラグイン）。外部接続の API が使う。
 *
 * 表（`SchemaRestriction`）に書いた型・項目だけを残し、リゾルバーは画面と同じものを使う。書いていないものは
 * スキーマに入らないため、画面のために足した型や、`fields` を並べた型に足した項目が、気づかないうちに公開されることはない
 */

/** 公開する型の決まり */
export type TypeRestriction = {
  /** 公開する項目。省略すると、`hiddenFields` を除いたすべての項目を公開する */
  fields?: readonly string[];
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
    return this.isPublicField(config) && this.isPublicType(config.type)
      ? config
      : null;
  }

  override onInputFieldConfig(
    config: PothosInputFieldConfig<Types>,
  ): PothosInputFieldConfig<Types> | null {
    this.unseen.delete(`${config.parentType}.${config.name}`);
    const isHidden =
      config.kind === "InputObject" &&
      this.restriction.hiddenInputFields[config.parentType]?.includes(
        config.name,
      );
    return isHidden ? null : config;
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

  private isPublicField({
    parentType,
    name,
  }: PothosOutputFieldConfig<Types>): boolean {
    const type = this.restriction.types[parentType];
    if (!type) {
      return false;
    }
    return type.fields
      ? type.fields.includes(name)
      : !type.hiddenFields?.includes(name);
  }

  /** 文字列・数・enum のように、中に項目を持たない型は、いつでも公開してよい */
  private isPublicType(type: PothosOutputFieldType<Types>): boolean {
    if (type.kind === "List") {
      return this.isPublicType(type.type);
    }
    return (
      type.kind === "Scalar" ||
      type.kind === "Enum" ||
      this.buildCache.getTypeConfig(type.ref).name in this.restriction.types
    );
  }
}

/** 表の中で、名前を挙げている項目（`型.項目`） */
function listNamedFields({
  types,
  hiddenInputFields,
}: SchemaRestriction): string[] {
  return [
    ...Object.entries(types).flatMap(
      ([type, { fields = [], hiddenFields = [] }]) =>
        [...fields, ...hiddenFields].map((field) => `${type}.${field}`),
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

// 開発サーバーでは、このファイルを変えるたびに登録し直す
SchemaBuilder.allowPluginReRegistration = true;
SchemaBuilder.registerPlugin("restriction", RestrictionPlugin);
