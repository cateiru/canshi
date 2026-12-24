import SchemaBuilder, { ObjectRef } from "@pothos/core";
import ComplexityPlugin from "@pothos/plugin-complexity";
import type { GraphqlContext } from "./context";
import { COMPLEXITY_OPTIONS } from "./limits";

/** Pothos に渡す型の設定 */
interface GraphqlSchemaTypes {
  Context: GraphqlContext;
  DefaultFieldNullability: false;
  Scalars: {
    ID: { Input: string; Output: string };
    LocalDate: { Input: string; Output: string };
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
  });
  // 機能ごとの定義が `builder.queryField` で項目を足す
  builder.queryType({});
  return builder;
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
