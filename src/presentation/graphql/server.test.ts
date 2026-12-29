// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import type { User } from "@/db/schema";
import { createGraphqlBuilder } from "./builder";
import { notFoundError, parseGraphqlInput } from "./errors";
import {
  MAX_QUERY_BREADTH,
  MAX_QUERY_DEPTH,
  MAX_REQUEST_BODY_BYTES,
} from "./limits";
import {
  connectionArgs,
  connectionComplexity,
  MAX_PAGE_SIZE,
  toRecordPageRequest,
} from "./pagination";
import { createGraphqlServer, GRAPHQL_PATH } from "./server";

/** 応答に出てはいけない、例外の中身 */
const SECRET = "D1_ERROR: 猫の名前はたま";

const resolved = vi.fn();
const consoleError = vi.fn();

beforeEach(() => {
  resolved.mockClear();
  consoleError.mockClear();
  vi.spyOn(console, "error").mockImplementation(consoleError);
});

afterEach(() => {
  vi.restoreAllMocks();
});

function createTestServer() {
  const builder = createGraphqlBuilder();
  const Node = builder.objectRef<object>("Node");
  Node.implement({
    fields: (t) => ({
      name: t.string({ resolve: () => "name" }),
      child: t.field({ type: Node, resolve: () => ({}) }),
      children: t.field({
        type: [Node],
        args: connectionArgs(builder),
        complexity: connectionComplexity,
        resolve: (_parent, args) => {
          toRecordPageRequest(args);
          return [];
        },
      }),
    }),
  });
  builder.queryFields((t) => ({
    node: t.field({
      type: Node,
      resolve: () => {
        resolved();
        return {};
      },
    }),
    broken: t.string({
      nullable: true,
      resolve: () => {
        throw new Error(SECRET);
      },
    }),
    // GraphQL のライブラリが、値を文言に入れたエラーを作る
    brokenNumber: t.int({
      nullable: true,
      resolve: () => SECRET as unknown as number,
    }),
    missing: t.string({
      nullable: true,
      resolve: () => {
        throw notFoundError("ねこ");
      },
    }),
    input: t.string({
      nullable: true,
      args: { name: t.arg.string({ required: true }) },
      resolve: (_root, args) =>
        parseGraphqlInput(
          z.object({ name: z.string().max(3, "3文字以内で入力してください") }),
          args,
        ).name,
    }),
  }));
  builder.mutationField("noop", (t) => t.boolean({ resolve: () => true }));
  return createGraphqlServer(builder.toSchema());
}

const server = createTestServer();

type Result = {
  data?: unknown;
  errors?: {
    message: string;
    path?: unknown[];
    extensions: { code: string; fieldErrors?: unknown };
  }[];
};

async function execute(query: string, variables?: Record<string, unknown>) {
  const response = await server.fetch(
    new Request(`https://canshi.test${GRAPHQL_PATH}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query, variables }),
    }),
    { user: { id: "user-1" } as User, env: {} as Env },
  );
  const text = await response.text();
  expect(text).not.toContain(SECRET);
  return { status: response.status, body: JSON.parse(text) as Result };
}

describe("エラーの形", () => {
  it.each(["broken", "brokenNumber"])(
    "想定外の例外（%s）は、中身を隠してログに残す",
    async (field) => {
      const { body } = await execute(`{ ${field} }`);

      expect(body).toEqual({
        data: { [field]: null },
        errors: [
          expect.objectContaining({
            message: expect.stringContaining("サーバーでエラーが発生しました"),
            path: [field],
            extensions: { code: "INTERNAL_SERVER_ERROR" },
          }),
        ],
      });
      // Mackerel に送る構造化イベントには、決まった文言と例外の名前だけを入れる
      expect(consoleError.mock.calls[0]).toEqual([
        {
          event: "app.error",
          message: "GraphQL の処理に失敗しました",
          errorName: expect.any(String),
        },
      ]);
    },
  );

  it("アプリが投げたエラーは、種類と文言をそのまま返し、ログに残さない", async () => {
    const { body } = await execute("{ missing }");

    expect(body.errors).toEqual([
      expect.objectContaining({
        message: "ねこが見つかりませんでした",
        extensions: { code: "NOT_FOUND" },
      }),
    ]);
    expect(consoleError).not.toHaveBeenCalled();
  });

  it("入力のエラーは、画面と同じ文言を項目ごとに返す", async () => {
    const { body } = await execute('{ input(name: "たまたま") }');

    expect(body.errors?.[0].extensions).toEqual({
      code: "BAD_USER_INPUT",
      fieldErrors: { name: ["3文字以内で入力してください"] },
    });
  });

  it("クエリ・変数の誤りは、直せるように中身を返す", async () => {
    const syntax = await execute("{");
    expect(syntax.body.errors?.[0].extensions.code).toBe(
      "GRAPHQL_PARSE_FAILED",
    );

    const unknownField = await execute("{ unknown }");
    expect(unknownField.body.errors?.[0]).toMatchObject({
      message: expect.stringContaining("unknown"),
      extensions: { code: "GRAPHQL_VALIDATION_FAILED" },
    });

    const variable = await execute(
      "query ($name: String!) { input(name: $name) }",
    );
    expect(variable.body.errors?.[0]).toMatchObject({
      message: expect.stringContaining("$name"),
      extensions: { code: "BAD_USER_INPUT" },
    });
    expect(consoleError).not.toHaveBeenCalled();
  });
});

describe("クエリの上限", () => {
  const nested = (depth: number) =>
    `{ node ${"{ child ".repeat(depth - 2)}{ name }${" }".repeat(depth - 2)} }`;

  it("深さの上限までは受け付け、超えたらリゾルバーを呼ばずに断る", async () => {
    expect((await execute(nested(MAX_QUERY_DEPTH))).body.errors).toBe(
      undefined,
    );
    resolved.mockClear();

    const { body } = await execute(nested(MAX_QUERY_DEPTH + 1));

    expect(body.errors?.[0].extensions.code).toBe("QUERY_TOO_COMPLEX");
    expect(resolved).not.toHaveBeenCalled();
  });

  it("別名を付けて同じ項目を並べても、数の上限で断る", async () => {
    const fields = Array.from(
      { length: MAX_QUERY_BREADTH / 2 + 1 },
      (_, index) => `a${index}: node { name }`,
    );

    const { body } = await execute(`{ ${fields.join(" ")} }`);

    expect(body.errors?.[0].extensions.code).toBe("QUERY_TOO_COMPLEX");
    expect(resolved).not.toHaveBeenCalled();
  });

  it("入れ子の一覧は、件数を掛けて数える", async () => {
    const lists = (args: string) =>
      `{ node { children${args} { children${args} { children${args} { name } } } } }`;

    expect((await execute(lists("(first: 10)"))).body.errors).toBe(undefined);
    // 件数を省略したときも、実際に読む件数（既定の件数）で数える
    for (const args of [
      `(first: ${MAX_PAGE_SIZE})`,
      `(last: ${MAX_PAGE_SIZE})`,
      "",
    ]) {
      expect(
        (await execute(lists(args))).body.errors?.[0].extensions.code,
      ).toBe("QUERY_TOO_COMPLEX");
    }
  });

  it("一覧の引数が正しくなければ、項目のエラーで断る", async () => {
    const list = (args: string) => `{ node { children(${args}) { name } } }`;

    expect((await execute(list(`first: ${MAX_PAGE_SIZE}`))).body.errors).toBe(
      undefined,
    );
    for (const [args, name] of [
      [`first: ${MAX_PAGE_SIZE + 1}`, "first"],
      ["last: 0", "last"],
      ["first: 1, last: 1", "last"],
      ['first: 1, before: "x"', "before"],
      ['after: "読めない値"', "after"],
      [`before: "${btoa("not-a-cursor")}"`, "before"],
    ]) {
      expect(
        (await execute(list(args))).body.errors?.[0].extensions,
      ).toMatchObject({
        code: "BAD_USER_INPUT",
        fieldErrors: { [name]: [expect.any(String)] },
      });
    }
  });

  it("大きすぎる本文・字句の多すぎるクエリは、実行せずに断る", async () => {
    const large = await execute(
      `{ node { name } } #${"a".repeat(MAX_REQUEST_BODY_BYTES)}`,
    );
    expect(large.status).toBe(413);

    const manyTokens = await execute(`{ ${"node { name } ".repeat(1_000)} }`);
    expect(manyTokens.body.errors?.[0].extensions.code).toBe(
      "GRAPHQL_PARSE_FAILED",
    );
    expect(resolved).not.toHaveBeenCalled();
  });
});
