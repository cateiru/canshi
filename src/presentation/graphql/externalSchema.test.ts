// @vitest-environment node
import { lexicographicSortSchema, printSchema } from "graphql";
import { describe, expect, it } from "vitest";
import type { User } from "@/db/schema";
import {
  errorCodeOf,
  executeGraphql,
} from "@/features/graphql/testing/executeGraphql";
import { createGraphqlBuilder, graphqlObjectRef } from "./builder";
import { toExternalSchema } from "./externalSchema";

type Toy = { id: string };
const toyRef = graphqlObjectRef<Toy>("Toy");
const boxRef = graphqlObjectRef<{ toys: Toy[] }>("Box");
const ownerRef = graphqlObjectRef<object>("Owner");
const secretRef = graphqlObjectRef<object>("Secret");

const TOYS: Toy[] = [{ id: "ball" }, { id: "mouse" }];

function buildSchema() {
  const builder = createGraphqlBuilder();
  builder.objectType(secretRef(builder), {
    fields: (t) => ({ note: t.string({ resolve: () => "秘密" }) }),
  });
  builder.objectType(ownerRef(builder), {
    directives: { internal: {} },
    fields: (t) => ({
      name: t.string({ directives: { api: {} }, resolve: () => "たろう" }),
      email: t.string({ resolve: () => "taro@example.com" }),
    }),
  });
  builder.objectType(toyRef(builder), {
    fields: (t) => ({
      id: t.exposeID("id"),
      price: t.int({ resolve: () => 100 }),
      secrets: t.field({
        type: [secretRef(builder)],
        directives: { internal: {} },
        resolve: () => [],
      }),
    }),
  });
  builder.objectType(boxRef(builder), {
    fields: (t) => ({
      toys: t.field({
        type: [toyRef(builder)],
        args: { limit: t.arg.int({ required: true, defaultValue: 10 }) },
        resolve: ({ toys }, { limit }) => toys.slice(0, limit),
      }),
      owner: t.field({ type: ownerRef(builder), resolve: () => ({}) }),
    }),
  });
  const ToyInput = builder.inputType("ToyInput", {
    fields: (t) => ({ name: t.string({ required: true }) }),
  });
  const SecretInput = builder.inputType("SecretInput", {
    fields: (t) => ({ note: t.string() }),
  });
  builder.queryFields((t) => ({
    box: t.field({
      type: boxRef(builder),
      directives: { api: {} },
      resolve: () => ({ toys: TOYS }),
    }),
    secret: t.field({ type: secretRef(builder), resolve: () => ({}) }),
  }));
  builder.mutationFields((t) => ({
    addToy: t.string({
      directives: { api: {} },
      args: { input: t.arg({ type: ToyInput, required: true }) },
      resolve: (_root, { input }) => input.name,
    }),
    breakToy: t.string({
      args: { input: t.arg({ type: SecretInput }) },
      resolve: () => "こわれた",
    }),
  }));
  return builder.toSchema();
}

const run = (query: string, schema = toExternalSchema(buildSchema())) =>
  executeGraphql({ id: "user-1" } as User, query, undefined, { schema });

describe("toExternalSchema", () => {
  it("api を付けた Query・Mutation と、そこからたどれる型だけを、internal の項目を除いて残す", () => {
    const schema = lexicographicSortSchema(toExternalSchema(buildSchema()));
    expect(printSchema(schema)).toBe(`type Box {
  owner: Owner!
  toys(limit: Int! = 10): [Toy!]!
}

type Mutation {
  addToy(input: ToyInput!): String!
}

type Owner {
  name: String!
}

type Query {
  box: Box!
}

type Toy {
  id: ID!
  price: Int!
}

input ToyInput {
  name: String!
}`);
  });

  it("もとのスキーマは変えない", async () => {
    const schema = buildSchema();
    const before = printSchema(schema);
    toExternalSchema(schema);
    expect(printSchema(schema)).toBe(before);
    expect(await run("{ secret { note } }", schema)).toEqual({
      data: { secret: { note: "秘密" } },
    });
  });

  it("残した項目は、画面と同じリゾルバーで読める", async () => {
    expect(
      await run("{ box { owner { name } toys(limit: 1) { id price } } }"),
    ).toEqual({
      data: {
        box: { owner: { name: "たろう" }, toys: [{ id: "ball", price: 100 }] },
      },
    });
  });

  it("残さなかった項目は、知らないものとして断る", async () => {
    for (const query of [
      "{ secret { note } }",
      "{ box { owner { email } } }",
      "{ box { toys { secrets { note } } } }",
      "mutation { breakToy }",
    ]) {
      const result = await run(query);
      expect(errorCodeOf(result)).toBe("GRAPHQL_VALIDATION_FAILED");
      expect(result.data).toBeUndefined();
    }
  });
});
