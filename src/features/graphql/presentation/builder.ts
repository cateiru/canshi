import SchemaBuilder, { ObjectRef } from "@pothos/core";
import ComplexityPlugin from "@pothos/plugin-complexity";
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
}

/**
 * GraphQL のスキーマを組み立てる builder（Pothos）を作る。
 * 項目は null にならないものとして扱い、null になりうるものだけに `nullable: true` を付ける
 */
export function createGraphqlBuilder() {
  const builder = new SchemaBuilder<GraphqlSchemaTypes>({
    defaultFieldNullability: false,
    plugins: [ComplexityPlugin],
    complexity: COMPLEXITY_OPTIONS,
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
 * 型の目印（ref）を builder ごとに 1 つ作って返す関数を作る。中身は、その型を持つ機能が
 * `builder.objectType(xxxRef(builder), …)` で定義し、ほかの機能からは同じ関数で参照する。
 * ref は定義した中身を持つため、モジュールの直下で 1 つだけ作ると、スキーマを作り直せなくなる
 */
export function graphqlObjectRef<Shape>(name: string) {
  const refs = new WeakMap<GraphqlBuilder, GraphqlObjectRef<Shape>>();
  return (builder: GraphqlBuilder): GraphqlObjectRef<Shape> => {
    const ref = refs.get(builder) ?? new ObjectRef(name);
    refs.set(builder, ref);
    return ref;
  };
}

type GraphqlObjectRef<Shape> = ObjectRef<
  GraphqlBuilder["$inferSchemaTypes"],
  Shape
>;
