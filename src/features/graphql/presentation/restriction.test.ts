// @vitest-environment node
import { printSchema } from "graphql";
import { describe, expect, it } from "vitest";
import type { User } from "@/db/schema";
import { errorCodeOf, executeGraphql } from "../testing/executeGraphql";
import { createGraphqlBuilder, graphqlObjectRef } from "./builder";
import type { SchemaRestriction } from "./restriction";

type Toy = { id: string };
const toyRef = graphqlObjectRef<Toy>("Toy");
const boxRef = graphqlObjectRef<{ toys: Toy[] }>("Box");
const hiddenRef = graphqlObjectRef<object>("Hidden");

const TOYS: Toy[] = [{ id: "ball" }, { id: "mouse" }];

function buildSchema(restriction?: SchemaRestriction) {
  const builder = createGraphqlBuilder(restriction);
  builder.objectType(hiddenRef(builder), {
    fields: (t) => ({ note: t.string({ resolve: () => "秘密" }) }),
  });
  builder.objectType(toyRef(builder), {
    fields: (t) => ({
      id: t.exposeID("id"),
      price: t.int({ resolve: () => 100 }),
      hidden: t.field({ type: hiddenRef(builder), resolve: () => ({}) }),
      hiddenList: t.field({ type: [hiddenRef(builder)], resolve: () => [] }),
    }),
  });
  builder.objectType(boxRef(builder), {
    fields: (t) => ({
      toys: t.field({
        type: [toyRef(builder)],
        args: { limit: t.arg.int({ required: true, defaultValue: 10 }) },
        resolve: ({ toys }, { limit }) => toys.slice(0, limit),
      }),
      size: t.int({ resolve: () => 3 }),
    }),
  });
  const Prize = builder.unionType("Prize", {
    types: [toyRef(builder), hiddenRef(builder)],
    resolveType: () => "Toy",
  });
  const ToyInput = builder.inputType("ToyInput", {
    fields: (t) => ({
      name: t.string({ required: true }),
      price: t.int(),
    }),
  });
  builder.queryFields((t) => ({
    box: t.field({ type: boxRef(builder), resolve: () => ({ toys: TOYS }) }),
    hidden: t.field({ type: hiddenRef(builder), resolve: () => ({}) }),
    prize: t.field({ type: Prize, resolve: () => TOYS[0] }),
  }));
  builder.mutationFields((t) => ({
    addToy: t.string({
      args: { input: t.arg({ type: ToyInput, required: true }) },
      resolve: (_root, { input }) => JSON.stringify(input),
    }),
    breakToy: t.string({ resolve: () => "こわれた" }),
  }));
  return builder.toSchema();
}

const RESTRICTION = {
  types: {
    Query: { fields: ["box"] },
    Mutation: { fields: ["addToy"] },
    Box: { hiddenFields: ["size"] },
    Toy: {},
  },
  hiddenInputFields: { ToyInput: ["price"] },
} satisfies SchemaRestriction;

const run = (query: string, restriction: SchemaRestriction = RESTRICTION) =>
  executeGraphql({ id: "user-1" } as User, query, undefined, {
    schema: buildSchema(restriction),
  });

describe("公開する型・項目の絞り込み", () => {
  it("表に書いた型・項目・入力だけがスキーマに残る", () => {
    expect(printSchema(buildSchema(RESTRICTION))).toBe(`type Box {
  toys(limit: Int! = 10): [Toy!]!
}

type Mutation {
  addToy(input: ToyInput!): String!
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

  it("表を渡さなければ、すべての項目が残る", () => {
    const schema = printSchema(buildSchema());
    expect(schema).toContain("hidden: Hidden!");
    expect(schema).toContain("breakToy");
    expect(schema).toContain("price: Int\n");
  });

  it("残した項目は、画面と同じリゾルバーで読める", async () => {
    expect(await run("{ box { toys(limit: 1) { id price } } }")).toEqual({
      data: { box: { toys: [{ id: "ball", price: 100 }] } },
    });
  });

  it("残さなかった項目・入力は、知らないものとして断る", async () => {
    for (const query of [
      "{ hidden { note } }",
      "{ box { size } }",
      "mutation { breakToy }",
      'mutation { addToy(input: { name: "鈴", price: 1 }) }',
    ]) {
      const result = await run(query);
      expect(errorCodeOf(result)).toBe("GRAPHQL_VALIDATION_FAILED");
      expect(result.data).toBeUndefined();
    }
  });

  it("書き込みを 1 つも公開しなければ、Mutation のないスキーマになる", async () => {
    const { Mutation: _, ...types } = RESTRICTION.types;
    const readOnly = { ...RESTRICTION, types };

    expect(buildSchema(readOnly).getMutationType()).toBeUndefined();
    expect(await run("{ box { toys(limit: 1) { id } } }", readOnly)).toEqual({
      data: { box: { toys: [{ id: "ball" }] } },
    });
  });

  it("union を公開するときは、含まれる型も表に書かなければ断る", () => {
    const withPrize = {
      ...RESTRICTION.types,
      Query: { fields: ["prize"] },
      Prize: {},
    };
    const build = (types: SchemaRestriction["types"]) =>
      buildSchema({ ...RESTRICTION, types });

    expect(() => build(withPrize)).toThrow("Prize.Hidden");
    expect(printSchema(build({ ...withPrize, Hidden: {} }))).toContain(
      "union Prize = Hidden | Toy",
    );
  });

  it.each([
    ["型", { types: { ...RESTRICTION.types, Ball: {} } }, "Ball"],
    [
      "項目",
      {
        types: { ...RESTRICTION.types, Query: { fields: ["box", "ball"] } },
      },
      "Query.ball",
    ],
    [
      "公開しない項目",
      { types: { ...RESTRICTION.types, Box: { hiddenFields: ["sizes"] } } },
      "Box.sizes",
    ],
    [
      "公開しない入力の項目",
      { hiddenInputFields: { ToyInput: ["prices"] } },
      "ToyInput.prices",
    ],
  ])(
    "定義にない%sを書いた表は、スキーマを作るときに断る",
    (_label, part, name) => {
      expect(() => buildSchema({ ...RESTRICTION, ...part })).toThrow(name);
    },
  );
});
