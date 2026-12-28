import { act, render, screen, waitFor } from "@testing-library/react";
import { StrictMode, useState, useTransition } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GraphqlProvider } from "./GraphqlProvider";
import { GraphqlQueryFallback } from "./GraphqlQueryFallback";
import type { GraphqlDocument } from "./request";
import { useGraphqlAction } from "./useGraphqlAction";
import { useGraphqlDelete, useGraphqlDeleteAndLeave } from "./useGraphqlDelete";
import { submitGraphqlForm, useGraphqlMutation } from "./useGraphqlMutation";
import { useGraphqlQuery } from "./useGraphqlQuery";
import { useGraphqlQueryOnOpen } from "./useGraphqlQueryOnOpen";

const addToast = vi.hoisted(() => vi.fn());
vi.mock("@/components/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/ui")>()),
  addToast,
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  useRouter: () => ({ refresh: vi.fn() }),
}));

const QUERY =
  "query Name($id: ID!) { name(id: $id) }" as unknown as GraphqlDocument<
    { name: string },
    { id: string }
  >;
const MUTATION = "mutation Rename { rename }" as unknown as GraphqlDocument<
  { rename: boolean },
  Record<string, never>
>;

const VIEWER_QUERY =
  "query Unread { viewer { id unreadNotificationCount __typename } }" as unknown as GraphqlDocument<
    { viewer: { unreadNotificationCount: number } },
    Record<string, never>
  >;
/** 応答で、未読の件数が古くなる書き込み（`cache.ts` の `updates`） */
const DISMISS_MUTATION =
  'mutation Dismiss { dismissNotification(id: "1") { notification { id status __typename } __typename } }' as unknown as GraphqlDocument<
    unknown,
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

/** 開いたまま、読む引数を変える・読み直す */
function Pages() {
  const [id, setId] = useState("1");
  const query = useGraphqlQuery(QUERY, { id });
  return (
    <>
      <button type="button" onClick={() => setId("2")}>
        次へ
      </button>
      <button type="button" onClick={() => void query.reload()}>
        読み直す
      </button>
      {query.status === "success" ? (
        <p>
          {query.isPrevious ? "前の" : ""}名前：{query.data.name}
          <small>id：{query.variables.id}</small>
        </p>
      ) : (
        <GraphqlQueryFallback query={query} />
      )}
    </>
  );
}

/** 開いてから読む */
function NameOnOpen() {
  const { data, onOpen, fallback } = useGraphqlQueryOnOpen(QUERY, { id: "1" });
  return (
    <>
      <button type="button" onClick={onOpen}>
        開く
      </button>
      {fallback ? fallback : <p>名前：{data?.name}</p>}
    </>
  );
}

/** 書き込んで、結果をフォームの状態として出す */
function RenameForm() {
  const rename = useGraphqlMutation(MUTATION);
  const [state, setState] = useState<unknown>();
  return (
    <>
      <button
        type="button"
        onClick={async () =>
          setState(
            await submitGraphqlForm(() => rename({}), "/next", {
              hiddenFields: ["targetId"],
            }),
          )
        }
      >
        書き込む
      </button>
      <output>{JSON.stringify(state)}</output>
    </>
  );
}

/** 編集画面から、編集しているものを削除する */
function DeleteAndLeave() {
  const remove = useGraphqlDeleteAndLeave(MUTATION, "/list");
  const [state, setState] = useState<unknown>();
  return (
    <>
      <button type="button" onClick={async () => setState(await remove({}))}>
        削除する
      </button>
      <output>{JSON.stringify(state)}</output>
    </>
  );
}

/** 一覧から削除する。読み直し（`reload`）が終わるまで、削除中のままにする */
function DeleteFromList({
  reload,
  onDeleted,
}: {
  reload: () => Promise<void>;
  onDeleted: () => void;
}) {
  const remove = useGraphqlDelete(MUTATION, reload);
  const [state, setState] = useState("");
  return (
    <>
      <button
        type="button"
        onClick={async () => {
          setState("削除中");
          await remove({}, onDeleted);
          setState("終わった");
        }}
      >
        削除する
      </button>
      <output>{state}</output>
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
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toMatchObject({
      query: expect.stringContaining("query Name("),
      variables: { id: "1" },
    });
  });

  it("サーバーでは読まず、ブラウザで動き出してから 1 回だけ読む", async () => {
    fetchMock.mockImplementation(() => reply({ data: { name: "たま" } }));
    const app = (
      <StrictMode>
        <GraphqlProvider userId="user-1">
          <Name />
        </GraphqlProvider>
      </StrictMode>
    );
    const container = document.createElement("div");
    container.innerHTML = renderToString(app);
    await Promise.resolve();
    expect(container).toHaveTextContent("読み込んでいます");
    expect(fetchMock).not.toHaveBeenCalled();

    document.body.appendChild(container);
    const root = await act(async () => hydrateRoot(container, app));
    expect(await screen.findByText("名前：たま")).toBeVisible();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    act(() => root.unmount());
    container.remove();
  });

  it("別のページを読むあいだは前の内容を出し、読めなければエラーにする", async () => {
    fetchMock.mockImplementation(() => reply({ data: { name: "たま" } }));
    render(
      <GraphqlProvider userId="user-1">
        <Pages />
      </GraphqlProvider>,
    );
    await screen.findByText("名前：たま");

    let resolve: (response: Response) => void = () => {};
    fetchMock.mockImplementation(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    );
    await press("次へ");
    expect(screen.getByText("前の名前：たま")).toBeVisible();
    expect(screen.getByText("id：1")).toBeVisible();

    resolve(Response.json(failure("RATE_LIMITED")));
    expect(await screen.findByText("RATE_LIMITED の文言")).toBeVisible();
    expect(screen.queryByText("前の名前：たま")).toBeNull();
  });

  it("読み直しに失敗しても、表示を続ける", async () => {
    fetchMock.mockImplementation(() => reply({ data: { name: "たま" } }));
    render(
      <GraphqlProvider userId="user-1">
        <Pages />
      </GraphqlProvider>,
    );
    await screen.findByText("名前：たま");

    fetchMock.mockImplementation(() => reply(failure("RATE_LIMITED")));
    await press("読み直す");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.getByText("名前：たま")).toBeVisible();
  });

  it("読み込みの途中で読み直したら、終わってからもう一度読む", async () => {
    const resolves: ((response: Response) => void)[] = [];
    fetchMock.mockImplementation(
      () => new Promise((done) => resolves.push(done)),
    );
    render(
      <GraphqlProvider userId="user-1">
        <Pages />
      </GraphqlProvider>,
    );
    await waitFor(() => expect(resolves).toHaveLength(1));
    await press("読み直す");
    expect(resolves).toHaveLength(1);

    resolves[0](Response.json({ data: { name: "古い" } }));
    await waitFor(() => expect(resolves).toHaveLength(2));
    resolves[1](Response.json({ data: { name: "新しい" } }));
    expect(await screen.findByText("名前：新しい")).toBeVisible();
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

describe("useGraphqlQueryOnOpen", () => {
  it("開くまでは読まず、読み込み中とも伝えない。開いたら読む", async () => {
    let send = () => {};
    fetchMock.mockImplementation(
      () =>
        new Promise((resolve) => {
          send = () => resolve(Response.json({ data: { name: "たま" } }));
        }),
    );
    render(
      <GraphqlProvider userId="user-1">
        <NameOnOpen />
      </GraphqlProvider>,
    );
    await act(async () => {});
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.queryByText(/名前/)).not.toBeInTheDocument();

    await press("開く");
    expect(screen.getByRole("status")).toHaveAttribute("aria-busy", "true");

    send();
    expect(await screen.findByText("名前：たま")).toBeVisible();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("useGraphqlMutation・submitGraphqlForm", () => {
  const submit = async (body: () => Promise<Response>) => {
    fetchMock.mockReset();
    fetchMock.mockImplementation(body);
    const { unmount } = render(
      <GraphqlProvider userId="user-1">
        <RenameForm />
      </GraphqlProvider>,
    );
    await press("書き込む");
    await waitFor(() =>
      expect(screen.getByRole("status")).not.toBeEmptyDOMElement(),
    );
    const state = JSON.parse(screen.getByRole("status").textContent ?? "");
    unmount();
    return state;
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
    // 入力欄のない項目のエラーは、フォーム全体のエラーとして出す
    expect(
      await submit(() =>
        reply(
          failure("BAD_USER_INPUT", { fieldErrors: { targetId: ["ない"] } }),
        ),
      ),
    ).toEqual({ formError: "ない" });
    expect(await submit(() => reply(failure("FORBIDDEN")))).toEqual({
      formError: "FORBIDDEN の文言",
    });
  });

  it("GraphQL の応答を受け取れなければ通信のエラーにし、繰り返し送らない", async () => {
    const networkError = {
      formError: expect.stringContaining("通信できませんでした"),
    };
    expect(
      await submit(() => Promise.reject(new TypeError("Failed to fetch"))),
    ).toEqual(networkError);
    expect(
      await submit(() => Promise.resolve(new Response("<html>502</html>"))),
    ).toEqual(networkError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("サーバーがエラーのステータスで断っても、その文言を使う", async () => {
    expect(
      await submit(() =>
        Promise.resolve(
          Response.json(
            { errors: failure("RATE_LIMITED").errors },
            { status: 429 },
          ),
        ),
      ),
    ).toEqual({ formError: "RATE_LIMITED の文言" });
  });
});

/** 操作すると古くなるものを、開いたまま読み直す */
function UnreadCount() {
  const query = useGraphqlQuery(VIEWER_QUERY, {});
  const dismiss = useGraphqlAction(DISMISS_MUTATION, query.reload);
  const [isPending, startTransition] = useTransition();
  if (query.status !== "success") {
    return null;
  }
  return (
    <button
      type="button"
      onClick={() =>
        startTransition(async () => {
          await dismiss({});
        })
      }
    >
      未読 {query.data.viewer.unreadNotificationCount} 件
      {isPending ? "（処理中）" : ""}
    </button>
  );
}

describe("useGraphqlAction", () => {
  const viewer = (unreadNotificationCount: number) =>
    Response.json({
      data: {
        viewer: { __typename: "Viewer", id: "user-1", unreadNotificationCount },
      },
    });

  it("操作で古くなったものを、1 回だけ読み直して、終わるまで待つ", async () => {
    const sent: string[] = [];
    const reads: ((response: Response) => void)[] = [];
    fetchMock.mockImplementation((_url, init) => {
      const { query } = JSON.parse(String(init.body));
      if (query.includes("mutation")) {
        sent.push("書き込み");
        return reply({
          data: {
            dismissNotification: {
              __typename: "SaveNotificationPayload",
              notification: {
                __typename: "Notification",
                id: "1",
                status: "DISMISSED",
              },
            },
          },
        });
      }
      sent.push("読み取り");
      return new Promise((resolve) => reads.push(resolve));
    });
    render(
      <GraphqlProvider userId="user-1">
        <UnreadCount />
      </GraphqlProvider>,
    );
    await waitFor(() => expect(reads).toHaveLength(1));
    reads[0](viewer(2));

    await screen.findByRole("button");
    await press("未読 2 件");
    await waitFor(() => expect(reads.length).toBeGreaterThan(1));
    expect(screen.getByRole("button")).toHaveTextContent("（処理中）");
    await act(async () => {
      for (const read of reads.slice(1)) {
        read(viewer(1));
      }
    });
    await waitFor(() =>
      expect(screen.getByRole("button").textContent).toBe("未読 1 件"),
    );
    expect(sent).toEqual(["読み取り", "書き込み", "読み取り"]);
  });
});

describe("useGraphqlDelete", () => {
  it.each([
    {
      name: "削除できたとき",
      body: { data: { rename: true } },
      toasts: [],
      deleted: 1,
    },
    {
      name: "ほかの人がすでに削除していたとき",
      body: failure("NOT_FOUND"),
      toasts: [],
      deleted: 1,
    },
    {
      name: "失敗したとき",
      body: failure("CONFLICT"),
      toasts: [[{ title: "CONFLICT の文言", color: "error" }]],
      deleted: 0,
    },
  ])("$name、一覧を読み直すまで待つ", async ({ body, toasts, deleted }) => {
    addToast.mockReset();
    fetchMock.mockImplementation(() => reply(body));
    let finish = () => {};
    const reload = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    const onDeleted = vi.fn();
    render(
      <GraphqlProvider userId="user-1">
        <DeleteFromList reload={reload} onDeleted={onDeleted} />
      </GraphqlProvider>,
    );

    await press("削除する");
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    expect(addToast.mock.calls).toEqual(toasts);
    expect(screen.getByRole("status")).toHaveTextContent("削除中");
    expect(onDeleted).not.toHaveBeenCalled();

    await act(async () => finish());
    expect(screen.getByRole("status")).toHaveTextContent("終わった");
    expect(onDeleted).toHaveBeenCalledTimes(deleted);
  });
});

describe("useGraphqlDeleteAndLeave", () => {
  const remove = async (body: Reply) => {
    addToast.mockReset();
    fetchMock.mockReset();
    fetchMock.mockImplementation(() => reply(body));
    const { unmount } = render(
      <GraphqlProvider userId="user-1">
        <DeleteAndLeave />
      </GraphqlProvider>,
    );
    await press("削除する");
    await waitFor(() =>
      expect(screen.getByRole("status")).not.toBeEmptyDOMElement(),
    );
    const state = JSON.parse(screen.getByRole("status").textContent ?? "");
    unmount();
    return state;
  };

  it("削除したら移る先を返す。ほかの人がすでに削除していたときも同じにする", async () => {
    const deleted = { redirectTo: "/list" };
    expect(await remove({ data: { rename: true } })).toEqual(deleted);
    expect(await remove(failure("NOT_FOUND"))).toEqual(deleted);
    expect(addToast).not.toHaveBeenCalled();
  });

  it("失敗したら、移らずにトーストで知らせる", async () => {
    expect(await remove(failure("CONFLICT"))).toEqual({});
    expect(addToast).toHaveBeenCalledWith({
      title: "CONFLICT の文言",
      color: "error",
    });
  });
});
