import { act, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GraphqlProvider } from "./GraphqlProvider";
import { GraphqlQueryFallback } from "./GraphqlQueryFallback";
import type { GraphqlDocument } from "./request";
import { submitGraphqlForm, useGraphqlMutation } from "./useGraphqlMutation";
import { useGraphqlQuery } from "./useGraphqlQuery";

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  useRouter: () => ({ refresh: vi.fn() }),
}));

const QUERY = "query Name { name }" as unknown as GraphqlDocument<
  { name: string },
  { id: string }
>;
const MUTATION = "mutation Rename { rename }" as unknown as GraphqlDocument<
  { rename: boolean },
  Record<string, never>
>;

type Reply = { data?: unknown; errors?: unknown[] };
const fetchMock =
  vi.fn<(url: string, init: RequestInit) => Promise<Response>>();

const reply = (body: Reply) => Promise.resolve(Response.json(body));
const failure = (code: string, extensions: object = {}) => ({
  data: null,
  errors: [{ message: `${code} の文言`, extensions: { code, ...extensions } }],
});

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function Name({ id = "1", forEditing = false }) {
  const query = useGraphqlQuery(QUERY, { id }, { forEditing });
  return query.status === "success" ? (
    <p>名前：{query.data.name}</p>
  ) : (
    <GraphqlQueryFallback query={query} />
  );
}

/** 一覧と編集画面を行き来する */
function ListAndEdit() {
  const [isEditing, setIsEditing] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setIsEditing(true)}>
        編集へ
      </button>
      <Name key={String(isEditing)} forEditing={isEditing} />
    </>
  );
}

/** 一覧を閉じ、書き込んでから、もう一度開く */
function ListAndRename() {
  const [isShown, setIsShown] = useState(true);
  const rename = useGraphqlMutation(MUTATION);
  return (
    <>
      <button type="button" onClick={() => setIsShown((shown) => !shown)}>
        開閉
      </button>
      <button type="button" onClick={() => void rename({})}>
        書き込む
      </button>
      {isShown ? <Name /> : null}
    </>
  );
}

const press = (name: string) =>
  act(async () => screen.getByRole("button", { name }).click());

describe("useGraphqlQuery", () => {
  it("読み込み中を表示し、読み終わったら中身を表示する", async () => {
    fetchMock.mockImplementation(() => reply({ data: { name: "たま" } }));

    render(
      <GraphqlProvider userId="user-1">
        <Name />
      </GraphqlProvider>,
    );

    expect(screen.getByRole("status")).toHaveAttribute("aria-busy", "true");
    expect(await screen.findByText("名前：たま")).toBeVisible();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/app/graphql");
    expect(JSON.parse(String(init.body))).toEqual({
      query: "query Name { name }",
      variables: { id: "1" },
    });
  });

  it("読めなければ文言とボタンを出し、押すと読み直す", async () => {
    fetchMock.mockImplementation(() => reply(failure("RATE_LIMITED")));
    render(
      <GraphqlProvider userId="user-1">
        <Name />
      </GraphqlProvider>,
    );

    expect(await screen.findByText("RATE_LIMITED の文言")).toBeVisible();
    // 操作が集中しているときは、自動では読み直さない
    expect(fetchMock).toHaveBeenCalledTimes(1);

    fetchMock.mockImplementation(() => reply({ data: { name: "たま" } }));
    await press("もう一度読み込む");
    expect(await screen.findByText("名前：たま")).toBeVisible();
  });

  it("利用者が変わったら、前の人のデータを表示しない", async () => {
    fetchMock.mockImplementation(() => reply({ data: { name: "たま" } }));
    const { rerender } = render(
      <GraphqlProvider userId="user-1">
        <Name />
      </GraphqlProvider>,
    );
    await screen.findByText("名前：たま");

    fetchMock.mockImplementation(() => new Promise(() => {}));
    rerender(
      <GraphqlProvider userId="user-2">
        <Name />
      </GraphqlProvider>,
    );

    expect(screen.queryByText("名前：たま")).toBeNull();
    expect(screen.getByRole("status")).toBeInTheDocument();
  });

  it("編集では、前に読んだ値を表示せず、読み直した値を待つ", async () => {
    fetchMock.mockImplementation(() => reply({ data: { name: "古い" } }));
    render(
      <GraphqlProvider userId="user-1">
        <ListAndEdit />
      </GraphqlProvider>,
    );
    await screen.findByText("名前：古い");

    let resolve: (response: Response) => void = () => {};
    fetchMock.mockImplementation(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    );
    await press("編集へ");
    expect(screen.queryByText("名前：古い")).toBeNull();
    expect(screen.getByRole("status")).toBeInTheDocument();

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    resolve(Response.json({ data: { name: "新しい" } }));
    expect(await screen.findByText("名前：新しい")).toBeVisible();
  });
});

describe("useGraphqlMutation", () => {
  it("書き込んだら、ほかの画面で読んだデータを捨てる", async () => {
    fetchMock.mockImplementation(() => reply({ data: { name: "前" } }));
    render(
      <GraphqlProvider userId="user-1">
        <ListAndRename />
      </GraphqlProvider>,
    );
    await screen.findByText("名前：前");
    await press("開閉");

    fetchMock.mockImplementation(() => reply({ data: { rename: true } }));
    await press("書き込む");
    fetchMock.mockImplementation(() => new Promise(() => {}));
    await press("開閉");

    expect(screen.queryByText("名前：前")).toBeNull();
    expect(screen.getByRole("status")).toBeInTheDocument();
  });
});

describe("submitGraphqlForm", () => {
  const submit = async (body: () => Promise<Response>) => {
    fetchMock.mockImplementation(body);
    const { requestGraphql } = await import("./request");
    return submitGraphqlForm(() => requestGraphql(MUTATION, {}), "/next");
  };

  it("成功したら移る先を、失敗したら項目ごとか全体のエラーを返す", async () => {
    expect(await submit(() => reply({ data: { rename: true } }))).toEqual({
      redirectTo: "/next",
    });
    expect(
      await submit(() =>
        reply(failure("BAD_USER_INPUT", { fieldErrors: { memo: ["長い"] } })),
      ),
    ).toEqual({ fieldErrors: { memo: ["長い"] } });
    expect(await submit(() => reply(failure("FORBIDDEN")))).toEqual({
      formError: "FORBIDDEN の文言",
    });
  });

  it("GraphQL の応答を受け取れなければ、通信のエラーにする", async () => {
    const networkError = {
      formError: expect.stringContaining("通信できませんでした"),
    };
    expect(
      await submit(() => Promise.reject(new TypeError("Failed to fetch"))),
    ).toEqual(networkError);
    expect(
      await submit(() => Promise.resolve(new Response("<html>502</html>"))),
    ).toEqual(networkError);
  });
});
