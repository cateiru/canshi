import SchemaBuilder, { ObjectRef } from "@pothos/core";
import ComplexityPlugin from "@pothos/plugin-complexity";
import DirectivesPlugin from "@pothos/plugin-directives";
import { GraphQLError } from "graphql";
import type { GraphqlContext } from "./context";
import { COMPLEXITY_OPTIONS } from "./limits";

/** Pothos に渡す型の設定 */
interface GraphqlSchemaTypes {
  Context: GraphqlContext;
  DefaultFieldNullability: false;
  Scalars: {
    ID: { Input: string; Output: string };
    LocalDate: { Input: string; Output: string };
    LocalTime: { Input: string; Output: string };
    DateTime: { Input: Date; Output: Date };
  };
  /** 外部接続の API に公開するものを決める印（`./externalSchema.ts`） */
  Directives: {
    api: { locations: "FIELD_DEFINITION" };
    internal: { locations: "FIELD_DEFINITION" | "OBJECT" };
  };
}

/**
 * GraphQL のスキーマを組み立てる builder（Pothos）を作る。
 * 項目は null にならないものとして扱い、null になりうるものだけに `nullable: true` を付ける
 */
export function createGraphqlBuilder() {
  const builder = new SchemaBuilder<GraphqlSchemaTypes>({
    defaultFieldNullability: false,
    plugins: [ComplexityPlugin, DirectivesPlugin],
    complexity: COMPLEXITY_OPTIONS,
    directives: { useGraphQLToolsUnorderedDirectives: true },
  });
  builder.scalarType("LocalDate", {
    description: "時刻を持たない日付（YYYY-MM-DD）",
    serialize: String,
    parseValue: parseString,
  });
  builder.scalarType("LocalTime", {
    description:
      "時刻（HH:mm）。記録の日付・時刻は、記録した人の時計の数字のままで、タイムゾーンを持たない",
    serialize: String,
    parseValue: parseString,
  });
  builder.scalarType("DateTime", {
    description:
      "実際の日時（ISO 8601、UTC。例：2026-12-24T03:04:05.000Z）。応答だけに使う",
    serialize: (value) => value.toISOString(),
    parseValue: () => {
      throw new GraphQLError("DateTime は入力に使えません");
    },
  });
  // 機能ごとの定義が `builder.queryField`・`builder.mutationField` で項目を足す
  builder.queryType({});
  builder.mutationType({});
  return builder;
}

/**
 * 文字列であることだけを確かめる。日付・時刻の形は、画面と同じ文言を項目ごとに返せるよう、
 * 機能ごとの zod スキーマで確かめる（`parseGraphqlInput`）
 */
function parseString(value: unknown): string {
  if (typeof value !== "string") {
    throw new GraphQLError("文字列で指定してください");
  }
  return value;
}

export type GraphqlBuilder = ReturnType<typeof createGraphqlBuilder>;

/**
 * builder ごとに 1 回だけ作るもの（複数の機能で使う enum・結果の型など）を返す関数を作る。
 * モジュールの直下で 1 つだけ作ると、スキーマを作り直せなくなるため、どれも builder ごとに持つ
 */
export function graphqlDefinition<Definition>(
  define: (builder: GraphqlBuilder) => Definition,
) {
  const definitions = new WeakMap<GraphqlBuilder, { value: Definition }>();
  return (builder: GraphqlBuilder): Definition => {
    const definition = definitions.get(builder) ?? { value: define(builder) };
    definitions.set(builder, definition);
    return definition.value;
  };
}

/**
 * 型の目印（ref）を builder ごとに 1 つ作って返す関数を作る。中身は、その型を持つ機能が
 * `builder.objectType(xxxRef(builder), …)` で定義し、ほかの機能からは同じ関数で参照する
 */
export function graphqlObjectRef<Shape>(name: string) {
  return graphqlDefinition<GraphqlObjectRef<Shape>>(() => new ObjectRef(name));
}

type GraphqlObjectRef<Shape> = ObjectRef<
  GraphqlBuilder["$inferSchemaTypes"],
  Shape
>;
