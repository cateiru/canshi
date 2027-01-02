// @vitest-environment node
import { globSync, readFileSync } from "node:fs";
import { complexityFromQuery } from "@pothos/plugin-complexity";
import {
  type GraphQLInputType,
  isEnumType,
  isInputObjectType,
  isListType,
  isNonNullType,
  isRequiredInputField,
  parse,
  print,
  typeFromAST,
} from "graphql";
import { formatDocument } from "urql";
import { describe, expect, it } from "vitest";
import {
  MAX_QUERY_BREADTH,
  MAX_QUERY_COMPLEXITY,
  MAX_QUERY_DEPTH,
} from "../limits";
import { createGraphqlSchema } from "../schema";

const schema = createGraphqlSchema();

const documents = Object.values(
  import.meta.glob<Record<string, unknown>>("/src/**/*.generated.ts", {
    eager: true,
  }),
).flatMap((module) =>
  Object.entries(module)
    .filter(([name]) => name.endsWith("Document"))
    // urql は、キャッシュのためにどの項目にも `__typename` を足して送る
    .map(([name, document]) => ({
      name,
      query: print(formatDocument(parse(String(document)))),
    })),
);

/** iOS アプリのクエリ。Apollo iOS も、どの項目にも `__typename` を足して送る */
const iosDocument = parse(
  globSync("packages/ios/graphql/**/*.graphql")
    .map((file) => readFileSync(file, "utf8"))
    .join("\n"),
);
const iosFragments = iosDocument.definitions.filter(
  ({ kind }) => kind === "FragmentDefinition",
);
const iosDocuments = iosDocument.definitions
  .filter((definition) => definition.kind === "OperationDefinition")
  .map((definition) => ({
    name: `iOS の ${definition.name?.value}`,
    query: print(
      formatDocument({
        ...iosDocument,
        definitions: [definition, ...iosFragments],
      }),
    ),
  }));

const SCALAR_SAMPLES: Record<string, unknown> = {
  Boolean: true,
  Int: 1,
  Float: 1,
  LocalDate: "2026-12-01",
  LocalTime: "08:00",
  DateTime: "2026-12-01T08:00:00.000Z",
};

/** 型に合う値を作る。重さは値によらないため、中身は何でもよい */
function sampleOf(type: GraphQLInputType): unknown {
  if (isNonNullType(type)) {
    return sampleOf(type.ofType);
  }
  if (isListType(type)) {
    return [];
  }
  if (isEnumType(type)) {
    return type.getValues()[0].name;
  }
  if (isInputObjectType(type)) {
    return Object.fromEntries(
      Object.values(type.getFields())
        .filter(isRequiredInputField)
        .map((field) => [field.name, sampleOf(field.type)]),
    );
  }
  return SCALAR_SAMPLES[type.name] ?? "sample";
}

/** 必須の変数を埋める。省略できる変数（ページの位置など）は、画面を開いたときと同じく省略する */
function sampleVariables(query: string): Record<string, unknown> {
  const operation = parse(query).definitions.find(
    (definition) => definition.kind === "OperationDefinition",
  );
  return Object.fromEntries(
    (operation?.variableDefinitions ?? [])
      .filter(({ type }) => type.kind === "NonNullType")
      .map(({ variable, type }) => [
        variable.name.value,
        sampleOf(typeFromAST(schema, type) as GraphQLInputType),
      ]),
  );
}

// 上限を超えたクエリは、画面を開いたときに初めて断られる。件数の多い一覧を足したときに気づけるよう、ここで確かめる
describe("画面のクエリ", () => {
  it.each([...documents, ...iosDocuments])(
    "$name は、クエリの上限に収まる",
    ({ query }) => {
      const { depth, breadth, complexity } = complexityFromQuery(query, {
        schema,
        variables: sampleVariables(query),
      });

      expect(depth).toBeLessThanOrEqual(MAX_QUERY_DEPTH);
      expect(breadth).toBeLessThanOrEqual(MAX_QUERY_BREADTH);
      expect(complexity).toBeLessThanOrEqual(MAX_QUERY_COMPLEXITY);
    },
  );

  it("画面のクエリを読み込めている", () => {
    expect(documents.length).toBeGreaterThan(10);
    expect(iosDocuments.length).toBeGreaterThan(0);
  });
});
