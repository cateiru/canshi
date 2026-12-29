// @vitest-environment node
import { readFileSync } from "node:fs";
import {
  buildSchema,
  getVariableValues,
  type OperationDefinitionNode,
  parse,
  validate,
} from "graphql";
import { describe, expect, it } from "vitest";
import {
  API_MUTATION_EXAMPLE,
  API_MUTATION_EXAMPLE_VARIABLES,
  API_OPERATION_GROUPS,
  API_QUERY_EXAMPLE,
} from "./operations";

const schema = buildSchema(readFileSync("schema.external.graphql", "utf8"));
const listed = API_OPERATION_GROUPS.flatMap(({ operations }) => operations);

describe("API_OPERATION_GROUPS", () => {
  it.each([
    ["query", schema.getQueryType()],
    ["mutation", schema.getMutationType()],
  ])("公開している %s を、過不足なく載せる", (kind, type) => {
    expect(
      listed
        .filter((operation) => operation.kind === kind)
        .map(({ name }) => name)
        .sort(),
    ).toEqual(Object.keys(type?.getFields() ?? {}).sort());
  });
});

describe("ヘルプに載せる例", () => {
  it.each([API_QUERY_EXAMPLE, API_MUTATION_EXAMPLE])(
    "公開しているスキーマに合っている",
    (example) => {
      expect(validate(schema, parse(example))).toEqual([]);
    },
  );

  it("書き込みの例の変数が、入力の型に合っている", () => {
    const [operation] = parse(API_MUTATION_EXAMPLE).definitions;
    const { variableDefinitions } = operation as OperationDefinitionNode;
    expect(
      getVariableValues(
        schema,
        variableDefinitions ?? [],
        API_MUTATION_EXAMPLE_VARIABLES,
      ).errors,
    ).toBeUndefined();
  });
});
