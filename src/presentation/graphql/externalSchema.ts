import { getDirective, MapperKind, mapSchema } from "@graphql-tools/utils";
import { type GraphQLNamedType, GraphQLSchema } from "graphql";

/*
 * 画面・スマホアプリ用のスキーマから、外部接続の API に公開するものだけを残したスキーマを作るしくみ。
 * 公開するかは、定義に付けたディレクティブ（`directives: { api: {} }` など）で決める。
 *
 * - Query・Mutation の項目は、`api` を付けたものだけを公開する。画面のために足した書き込みが、気づかないうちに
 *   トークンから使えるようにならないようにするため
 * - ほかの型は、公開した Query・Mutation からたどれるものを、すべての項目ごと公開する。公開しない項目には
 *   `internal` を付ける
 * - 型に `internal` を付けると、Query・Mutation と同じく、`api` を付けた項目だけを公開する
 *
 * ディレクティブはコードの中だけの印で、書き出したスキーマには出ない。公開したものは `schema.external.graphql` でわかる
 */

type ExternalDirective = "api" | "internal";

export function toExternalSchema(schema: GraphQLSchema): GraphQLSchema {
  const has = (
    node: Parameters<typeof getDirective>[1],
    directive: ExternalDirective,
  ) => getDirective(schema, node, directive) !== undefined;
  /** `api` を付けた項目だけを公開する型か */
  const isOptIn = (type: GraphQLNamedType) =>
    type === schema.getQueryType() ||
    type === schema.getMutationType() ||
    has(type, "internal");

  const external = mapSchema(schema, {
    [MapperKind.OBJECT_FIELD]: (field, _name, typeName) => {
      const type = schema.getType(typeName);
      const isPublic =
        type && isOptIn(type) ? has(field, "api") : !has(field, "internal");
      return isPublic ? field : null;
    },
  });
  // 公開した Query・Mutation からたどれなくなった型を落とす
  return new GraphQLSchema({
    query: external.getQueryType(),
    mutation: external.getMutationType(),
    extensions: external.extensions,
  });
}
