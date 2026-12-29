// @vitest-environment node
import { printSchema } from "graphql";
import { describe, expect, it, vi } from "vitest";
import type { User } from "@/db/schema";
import { errorCodeOf, executeGraphql } from "../testing/executeGraphql";
import { createGraphqlBuilder, graphqlObjectRef } from "./builder";
import { AppGraphqlError } from "./errors";
import type { SchemaRestriction, TypeRestriction } from "./restriction";

type Toy = { id: string; isSecret: boolean };
const toyRef = graphqlObjectRef<Toy>("Toy");
const boxRef = graphqlObjectRef<{ toys: Toy[] }>("Box");
const hiddenRef = graphqlObjectRef<object>("Hidden");

const TOYS: Toy[] = [
  { id: "ball", isSecret: false },
  { id: "mouse", isSecret: true },
];

const resolveToys = vi.fn((_limit: number) => TOYS);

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
    }),
  });
  builder.objectType(boxRef(builder), {
    fields: (t) => ({
      toys: t.field({
        type: [toyRef(builder)],
        args: { limit: t.arg.int({ required: true, defaultValue: 10 }) },
        resolve: ({ toys }, { limit }) => {
          resolveToys(limit);
          return toys;
        },
      }),
      favorite: t.field({
        type: toyRef(builder),
        nullable: true,
        resolve: ({ toys }) => toys[1],
      }),
      first: t.field({
        type: toyRef(builder),
        resolve: ({ toys }) => toys[1],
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
    toy: t.field({
      type: toyRef(builder),
      nullable: true,
      args: { id: t.arg.id({ required: true }) },
      resolve: (_root, { id }) => TOYS.find((toy) => toy.id === id) ?? null,
    }),
    hidden: t.field({ type: hiddenRef(builder), resolve: () => ({}) }),
    prize: t.field({ type: Prize, resolve: () => TOYS[0] }),
    prizes: t.field({ type: [Prize], resolve: () => TOYS }),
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

const forbid = () => {
  throw new AppGraphqlError("FORBIDDEN", "許可されていません");
};

const RESTRICTION = {
  types: {
    Query: { fields: { box: {}, toy: {} } },
    Mutation: { fields: { addToy: {} } },
    Box: { hiddenFields: ["size"] },
    Toy: { label: "おもちゃ", isVisible: ({ isSecret }: Toy) => !isSecret },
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
  favorite: Toy
  first: Toy!
  toys(limit: Int! = 10): [Toy!]!
}

type Mutation {
  addToy(input: ToyInput!): String!
}

type Query {
  box: Box!
  toy(id: ID!): Toy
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

  it("書き込みを 1 つも公開しなければ、Mutation のないスキーマになる", async () => {
    const { Mutation: _, ...types } = RESTRICTION.types;
    const readOnly = { ...RESTRICTION, types };

    expect(buildSchema(readOnly).getMutationType()).toBeUndefined();
    expect(await run('{ toy(id: "ball") { id } }', readOnly)).toEqual({
      data: { toy: { id: "ball" } },
    });
  });

  it("union を公開するときは、含まれる型も表に書かなければ断る", () => {
    const withPrize = {
      ...RESTRICTION.types,
      Query: { fields: { prize: {} } },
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
        types: {
          ...RESTRICTION.types,
          Query: { fields: { box: {}, toy: {}, ball: {} } },
        },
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

describe("返す値の確認", () => {
  it("見せない値を、一覧からは除き、null にできる項目では null にする", async () => {
    expect(await run("{ box { toys { id } favorite { id } } }")).toEqual({
      data: { box: { toys: [{ id: "ball" }], favorite: null } },
    });
  });

  it("null にできない項目では、見つからないエラーにする", async () => {
    const result = await run("{ box { first { id } } }");
    expect(errorCodeOf(result)).toBe("NOT_FOUND");
    expect(result.data).toBeNull();
  });

  it("Query で直接読んだものは、null にできる項目でも見つからないエラーにする", async () => {
    const result = await run('{ toy(id: "mouse") { id } }');
    expect(result.errors?.[0]).toMatchObject({
      message: "おもちゃが見つかりませんでした",
      extensions: { code: "NOT_FOUND" },
    });
    expect(result.data).toEqual({ toy: null });
  });

  it("union を通して返すときも、値の実際の型と union の両方で確かめる", async () => {
    const readPrizes = async (prize: TypeRestriction) =>
      (
        await run("{ prizes { ... on Toy { id } } }", {
          ...RESTRICTION,
          types: {
            ...RESTRICTION.types,
            Query: { fields: { prizes: {} } },
            Prize: prize,
            Hidden: {},
          },
        })
      ).data;

    expect(await readPrizes({})).toEqual({ prizes: [{ id: "ball" }] });
    expect(await readPrizes({ isVisible: () => false })).toEqual({
      prizes: [],
    });
  });
});

describe("項目ごとの決まり", () => {
  const withBoxToys = (toys: object): SchemaRestriction => ({
    ...RESTRICTION,
    types: { ...RESTRICTION.types, Box: { fields: { toys } } },
  });

  it("確認で断ると、リゾルバーを呼ばない", async () => {
    resolveToys.mockClear();
    const result = await run(
      "{ box { toys { id } } }",
      withBoxToys({ check: forbid }),
    );
    expect(errorCodeOf(result)).toBe("FORBIDDEN");
    expect(resolveToys).not.toHaveBeenCalled();
  });

  it("確認が返した引数で、リゾルバーを呼ぶ", async () => {
    resolveToys.mockClear();
    await run(
      "{ box { toys(limit: 5) { id } } }",
      withBoxToys({
        check: ({ args }: { args: { limit: number } }) => ({
          limit: Math.min(args.limit, 2),
        }),
      }),
    );
    expect(resolveToys).toHaveBeenCalledWith(2);
  });

  it("結果を変えられ、変えた後の値を確かめる", async () => {
    const result = await run(
      "{ box { toys { id } } }",
      withBoxToys({
        transform: (toys: Toy[]) => [...toys, { id: "bell", isSecret: false }],
      }),
    );
    expect(result.data.box.toys).toEqual([{ id: "ball" }, { id: "bell" }]);
  });

  it("null にならない項目を、null にできるようにする", async () => {
    const restriction = {
      ...RESTRICTION,
      types: {
        ...RESTRICTION.types,
        Box: { fields: { first: { nullable: true } } },
      },
    } satisfies SchemaRestriction;
    expect(printSchema(buildSchema(restriction))).toContain("  first: Toy\n");
    expect(await run("{ box { first { id } } }", restriction)).toEqual({
      data: { box: { first: null } },
    });
  });

  it("一度に読む量の上限は、確認より先に確かめる", async () => {
    const check = vi.fn();
    const fields = Array.from({ length: 600 }, (_, i) => `t${i}: __typename`);
    const result = await run(`{ box { ${fields.join(" ")} } }`, {
      ...RESTRICTION,
      types: { ...RESTRICTION.types, Query: { fields: { box: { check } } } },
    });
    expect(errorCodeOf(result)).toBe("QUERY_TOO_COMPLEX");
    expect(check).not.toHaveBeenCalled();
  });
});
