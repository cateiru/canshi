import { act, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GraphqlProvider } from "@/features/graphql/presentation/client/GraphqlProvider";
import { renderWithRouter } from "@/features/navigation/testing/renderWithRouter";
import { DeleteAccountPage } from "./DeleteAccountPage";

vi.mock("@/features/navigation/router", () => ({
  notFound: vi.fn(),
  useRouter: () => ({ refresh: vi.fn() }),
}));

const fetchMock =
  vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const assign = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  assign.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("location", { ...window.location, assign });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

type Action = "DELETE" | "TRANSFER" | "LEAVE";

const household = (
  action: Action,
  name: string,
  { cats = 0, successors = [] as string[] } = {},
) => ({
  __typename: "AccountDeletionHousehold",
  action,
  household: {
    __typename: "Household",
    id: name,
    name,
    cats: Array.from({ length: cats }, (_, index) => ({
      __typename: "Cat",
      id: `${name}-${index}`,
    })),
  },
  successorCandidates: successors.map((successor) => ({
    __typename: "HouseholdMember",
    userId: `id-${successor}`,
    name: successor,
  })),
});

const plan = (version: string, ...households: ReturnType<typeof household>[]) =>
  Response.json({
    data: {
      viewer: {
        __typename: "Viewer",
        id: "me",
        accountDeletion: {
          __typename: "AccountDeletionPlan",
          version,
          households,
        },
      },
    },
  });

const WORK = household("DELETE", "仕事場", { cats: 1 });
const HOME = household("TRANSFER", "わが家", { successors: ["家族", "祖父"] });
const PARENTS = household("LEAVE", "実家");

async function openPage(response: Response) {
  fetchMock.mockResolvedValueOnce(response);
  renderWithRouter(
    <GraphqlProvider>
      <DeleteAccountPage />
    </GraphqlProvider>,
  );
  await screen.findByRole("button", { name: "アカウントを削除" });
}

const openDialog = () => {
  act(() => screen.getByRole("button", { name: "アカウントを削除" }).click());
  return screen.getByRole("dialog", { name: "アカウントを削除しますか？" });
};

const confirm = (dialog: HTMLElement) =>
  act(async () =>
    within(dialog).getByRole("button", { name: "削除する" }).click(),
  );

const lastVariables = () =>
  JSON.parse(String(fetchMock.mock.lastCall?.[1].body)).variables;

describe("DeleteAccountPage", () => {
  it("家ごとに、削除・引き継ぎ・抜けるだけを分けて見せる", async () => {
    await openPage(plan("v1", WORK, HOME, PARENTS));

    expect(
      screen.getByRole("region", { name: "一緒に削除される家" }),
    ).toHaveTextContent("仕事場ねこ 1 匹と、記録・写真もすべて");
    expect(
      within(
        screen.getByRole("region", { name: "わが家を引き継ぐ人" }),
      ).getByRole("button", { name: /次のオーナー/ }),
    ).toHaveTextContent("家族");
    expect(
      screen.getByRole("region", { name: "自動で抜ける家" }),
    ).toHaveTextContent("実家メンバーから外れます");
    expect(
      screen.getByRole("link", { name: "実家の記録の出力" }),
    ).toHaveAttribute("href", "/settings/households/実家/record-exports");
  });

  it("自分だけの家しかなければ、先に家を消さなくてよいことを伝える", async () => {
    await openPage(plan("v1", WORK));

    expect(
      screen.getByRole("region", { name: "一緒に削除されるもの" }),
    ).toHaveTextContent("先にねこや家を削除する必要はありません");
  });

  it("どの家にも入っていなければ、家の欄を出さない", async () => {
    await openPage(plan("v1"));

    expect(screen.queryByRole("region")).toBeNull();
    expect(within(openDialog()).queryByRole("list")).toBeNull();
  });

  it("選んだ人をダイアログで確かめ、見せた内容の版と一緒に送って、ログイン画面へ移る", async () => {
    await openPage(plan("v1", WORK, HOME, PARENTS));
    act(() => screen.getByRole("button", { name: /次のオーナー/ }).click());
    act(() => screen.getByRole("option", { name: "祖父" }).click());

    const dialog = openDialog();
    expect(
      within(dialog)
        .getAllByRole("listitem")
        .map(({ textContent }) => textContent),
    ).toEqual([
      "仕事場：ねこ 1 匹と、記録・写真も削除",
      "わが家：「祖父」がオーナーになる",
      "実家：メンバーから外れる",
    ]);

    fetchMock.mockResolvedValueOnce(
      Response.json({
        data: {
          deleteAccount: {
            __typename: "DeleteAccountPayload",
            redirectTo: "/login",
          },
        },
      }),
    );
    await confirm(dialog);

    expect(lastVariables()).toEqual({
      input: {
        version: "v1",
        successors: [{ householdId: "わが家", userId: "id-祖父" }],
      },
    });
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/login"));
    // 移り終わるまで、もう一度押せない
    expect(
      within(dialog).getByRole("button", { name: "削除中..." }),
    ).toBeDisabled();
  });

  it("確かめた後に内容が変わっていたら、読み直してもう一度確かめてもらう", async () => {
    await openPage(plan("v1", WORK, HOME));
    act(() => screen.getByRole("button", { name: /次のオーナー/ }).click());
    act(() => screen.getByRole("option", { name: "祖父" }).click());
    const dialog = openDialog();

    fetchMock.mockResolvedValueOnce(
      Response.json({
        data: null,
        errors: [{ message: "変わりました", extensions: { code: "CONFLICT" } }],
      }),
    );
    // 選んだ人が、家からいなくなった
    fetchMock.mockResolvedValueOnce(
      plan(
        "v2",
        household("DELETE", "仕事場", { cats: 2 }),
        household("TRANSFER", "わが家", { successors: ["家族"] }),
      ),
    );
    await confirm(dialog);

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(assign).not.toHaveBeenCalled();
    expect(screen.getByText("ねこ 2 匹と、記録・写真もすべて")).toBeVisible();
    expect(openDialog()).toHaveTextContent("「家族」がオーナーになる");
  });
});
