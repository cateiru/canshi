/** 大文字と小文字を変えても、元の値に戻せる形（snake_case の小文字） */
const ENUM_VALUE_PATTERN = /^[a-z][a-z0-9]*(_[a-z0-9]+)*$/;

type GraphqlEnumValues<Value extends string> = {
  [V in Value as Uppercase<V>]: { value: V };
};

/**
 * DB の値（`dark_brown`）から、`builder.enumType` に渡す GraphQL の enum の値（`DARK_BROWN`）を作る。
 * 大文字になるのはリクエストと応答だけで、リゾルバーの中では DB の値のまま扱える
 */
export function graphqlEnumValues<const Value extends string>(
  values: readonly Value[],
): GraphqlEnumValues<Value> {
  return Object.fromEntries(
    values.map((value) => {
      if (!ENUM_VALUE_PATTERN.test(value)) {
        throw new Error(`GraphQL の enum にできない値です: ${value}`);
      }
      return [value.toUpperCase(), { value }];
    }),
  ) as GraphqlEnumValues<Value>;
}
