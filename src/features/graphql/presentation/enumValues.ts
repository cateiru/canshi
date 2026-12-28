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

/**
 * DB の値ではない、コードの中の名前（`medicationDose`・`foodProduct:read`）から、GraphQL の enum の値
 * （`MEDICATION_DOSE`・`FOOD_PRODUCT_READ`）を作る。リゾルバーの中では、元の名前のまま扱える。
 * 値ごとの説明は `describe` で付ける
 */
export function graphqlNameEnumValues<const Value extends string>(
  values: readonly Value[],
  describe?: (value: Value) => string | undefined,
): Record<string, { value: Value; description?: string }> {
  return Object.fromEntries(
    values.map((value) => [
      toGraphqlNameEnum(value),
      { value, description: describe?.(value) },
    ]),
  );
}

/** 画面で、GraphQL で読んだ enum の値（`DARK_BROWN`）を、表示名やフォームで使う DB の値（`dark_brown`）に戻す */
export function fromGraphqlEnum<Value extends string>(value: Value) {
  return value.toLowerCase() as Lowercase<Value>;
}

type CamelCase<Value extends string> =
  Value extends `${infer Head}_${infer Rest}`
    ? `${Lowercase<Head>}${Capitalize<CamelCase<Rest>>}`
    : Lowercase<Value>;

type NameEnum<Value extends string> = Value extends `${infer Head}${infer Rest}`
  ? Head extends ":"
    ? `_${NameEnum<Rest>}`
    : Head extends Lowercase<Head>
      ? `${Uppercase<Head>}${NameEnum<Rest>}`
      : `_${Head}${NameEnum<Rest>}`
  : "";

/** コードの中の名前（`medicationDose`・`foodProduct:read`）を、`graphqlNameEnumValues` で作った enum の値にする */
export function toGraphqlNameEnum<Value extends string>(value: Value) {
  return value
    .replace(/[A-Z]/g, "_$&")
    .replaceAll(":", "_")
    .toUpperCase() as NameEnum<Value>;
}

/**
 * 画面で、コードの中の名前から作った enum の値（`MEDICATION_DOSE`。`graphqlNameEnumValues`）を、元の名前
 * （`medicationDose`）に戻す。`:` を含む名前には使えない（`_` になっていて、区別できないため）。代わりに、
 * 名前の一覧から `toGraphqlNameEnum` が同じになるものを探す
 */
export function fromGraphqlNameEnum<Value extends string>(value: Value) {
  return value
    .toLowerCase()
    .replace(/_([a-z])/g, (_, letter: string) =>
      letter.toUpperCase(),
    ) as CamelCase<Value>;
}

/** 画面で、DB の値（`dark_brown`）を、GraphQL に送る enum の値（`DARK_BROWN`）にする */
export function toGraphqlEnum<Value extends string>(value: Value) {
  return value.toUpperCase() as Uppercase<Value>;
}
