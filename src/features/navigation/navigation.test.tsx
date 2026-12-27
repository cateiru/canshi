import { act, fireEvent, render, screen } from "@testing-library/react";
import { type ReactNode, StrictMode } from "react";
import { createMemoryRouter, Outlet, useLocation } from "react-router";
import { RouterProvider } from "react-router/dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Link } from "./Link";
import { PageTransition } from "./PageTransition";
import { PAGE_NAVIGATION_TYPE } from "./pageCrossfade";
import { RouteAnnouncer } from "./RouteAnnouncer";
import { useRouter, useSearchParamsRecord } from "./router";

// jsdom には View Transition がなく、React が実際に動かすところまでは確かめられないため、付けた種類を記録する
const { types } = vi.hoisted(() => ({ types: [] as string[] }));
vi.mock("react", async (importOriginal) => {
  const react = await importOriginal<typeof import("react")>();
  return {
    ...react,
    addTransitionType: (type: string) => {
      types.push(type);
      react.addTransitionType(type);
    },
  };
});

function Location() {
  const { pathname, search } = useLocation();
  return <p data-testid="location">{pathname + search}</p>;
}

function Buttons() {
  const router = useRouter();
  return (
    <>
      <button type="button" onClick={() => router.push("/cats")}>
        push
      </button>
      <button type="button" onClick={() => router.replace("/cats")}>
        replace
      </button>
      <button
        type="button"
        onClick={() => router.replace("/cats", { isAnimated: false })}
      >
        redirect
      </button>
      <button type="button" onClick={router.back}>
        back
      </button>
    </>
  );
}

function Params() {
  return <output>{JSON.stringify(useSearchParamsRecord())}</output>;
}

/** `/start` を開く。移り方は jsdom の `window.location` と比べて決まるため、合わせておく */
async function open(content: ReactNode) {
  window.history.replaceState(null, "", "/start");
  const router = createMemoryRouter(
    [
      {
        element: (
          <PageTransition>
            <div>
              <RouteAnnouncer />
              <Location />
              <Outlet />
            </div>
          </PageTransition>
        ),
        children: [{ path: "*", element: content }],
      },
    ],
    { initialEntries: ["/before", "/start"] },
  );
  render(
    <StrictMode>
      <RouterProvider router={router} />
    </StrictMode>,
  );
  return router;
}

const click = async (element: HTMLElement, init?: MouseEventInit) => {
  await act(async () => {
    fireEvent.click(element, init);
  });
};
const location = () => screen.getByTestId("location").textContent;

beforeEach(() => {
  types.length = 0;
});

describe("Link", () => {
  it("ページを読み込み直さずに移り、別のページへ移った印を付ける", async () => {
    const router = await open(<Link href="/cats/tama?ym=2026-12">たま</Link>);
    expect(screen.getByRole("link")).toHaveAttribute(
      "href",
      "/cats/tama?ym=2026-12",
    );

    await click(screen.getByRole("link"));

    expect(location()).toBe("/cats/tama?ym=2026-12");
    expect(router.state.historyAction).toBe("PUSH");
    expect(types).toEqual([PAGE_NAVIGATION_TYPE]);
  });

  it("クエリだけが変わる移動では、別のページへ移った印を付けず、渡した種類だけを付ける", async () => {
    await open(
      <Link href="/start?ym=2026-11" transitionTypes={["calendar-prev"]}>
        前の月
      </Link>,
    );

    await click(screen.getByRole("link"));

    expect(location()).toBe("/start?ym=2026-11");
    expect(types).toEqual(["calendar-prev"]);
  });

  it("replace を指定すると、今の履歴エントリを置き換える", async () => {
    const router = await open(
      <Link href="/cats" replace>
        ねこ一覧
      </Link>,
    );

    await click(screen.getByRole("link"));

    expect(router.state.historyAction).toBe("REPLACE");
  });

  it("新しいタブで開く操作と、クリックを取り消したときは、移らない", async () => {
    await open(
      <>
        <Link href="/cats">ねこ一覧</Link>
        <Link href="/settings" onClick={(event) => event.preventDefault()}>
          設定
        </Link>
      </>,
    );

    await click(screen.getByRole("link", { name: "ねこ一覧" }), {
      ctrlKey: true,
    });
    await click(screen.getByRole("link", { name: "設定" }));

    expect(location()).toBe("/start");
  });
});

describe("useRouter", () => {
  it("push は履歴を増やし、replace は置き換える", async () => {
    const router = await open(<Buttons />);

    await click(screen.getByRole("button", { name: "replace" }));
    expect(router.state.historyAction).toBe("REPLACE");
    await click(screen.getByRole("button", { name: "push" }));
    expect(router.state.historyAction).toBe("PUSH");
    expect(location()).toBe("/cats");
  });

  it("動きを付けないように指定すると、別のページへ移った印を付けない", async () => {
    await open(<Buttons />);

    await click(screen.getByRole("button", { name: "redirect" }));

    expect(location()).toBe("/cats");
    expect(types).toEqual([]);
  });

  it("back は、別のページへ移った印を付けずに戻る", async () => {
    await open(<Buttons />);

    await click(screen.getByRole("button", { name: "back" }));

    expect(location()).toBe("/before");
    expect(types).toEqual([]);
  });
});

describe("useSearchParamsRecord", () => {
  it("同じ名前の項目がいくつもあるときは、配列にする", async () => {
    const router = await open(<Params />);

    await act(() => router.navigate("/start?ym=2026-12&label=a&label=b"));

    expect(screen.getByRole("status")).toHaveTextContent(
      '{"ym":"2026-12","label":["a","b"]}',
    );
  });
});

describe("RouteAnnouncer", () => {
  it("はじめに開いたページは伝えず、移った先のページの title を伝える", async () => {
    document.title = "ねこ一覧 | CANSHI";
    const router = await open(null);
    expect(screen.queryByText("ねこ一覧 | CANSHI")).not.toBeInTheDocument();

    document.title = "設定 | CANSHI";
    await act(() => router.navigate("/settings"));

    expect(screen.getByText("設定 | CANSHI")).toHaveAttribute(
      "aria-live",
      "assertive",
    );
  });
});
