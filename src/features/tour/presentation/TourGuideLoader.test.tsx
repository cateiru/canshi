import { act, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TourCookieState } from "@/domain/tour/tour";
import {
  encodeTourCookie,
  serializeTourCookie,
} from "@/domain/tour/tourCookie";
import { useViewer } from "@/features/auth/presentation/ViewerProvider";
import { renderWithRouter } from "@/features/navigation/testing/renderWithRouter";
import { TourGuideLoader } from "./TourGuideLoader";
import { TourStartCard } from "./TourStartCard";
import type { TourProgressQuery } from "./tour.generated";

const { push, usePathname, useGraphqlQuery } = vi.hoisted(() => ({
  push: vi.fn(),
  usePathname: vi.fn(),
  useGraphqlQuery: vi.fn(),
}));
vi.mock("@/features/navigation/router", () => ({
  usePathname,
  useRouter: () => ({ push }),
}));
vi.mock("@/features/auth/presentation/ViewerProvider", () => ({
  useViewer: vi.fn(),
}));
vi.mock("@/features/graphql/presentation/client/useGraphqlQuery", () => ({
  useGraphqlQuery,
}));

const NOTHING: TourProgressQuery = { households: [], cats: [] };
const HOUSEHOLD_ONLY: TourProgressQuery = {
  households: [
    { id: "home", foodProducts: [], feedingSchedules: [], feedingPresets: [] },
  ],
  cats: [],
};
const ALL: TourProgressQuery = {
  households: [
    {
      id: "home",
      foodProducts: [{ id: "food" }],
      feedingSchedules: [{ id: "schedule" }],
      feedingPresets: [{ id: "preset" }],
    },
  ],
  cats: [{ id: "cat" }],
};

function setCookie(state: TourCookieState, userId = "user-1") {
  // biome-ignore lint/suspicious/noDocumentCookie: ログインしたときにサーバーが付けるものの代わり
  document.cookie = serializeTourCookie(encodeTourCookie(userId, state));
}

const readCookie = () => decodeURIComponent(document.cookie);

function setViewer(id: string | null) {
  vi.mocked(useViewer).mockReturnValue({
    viewer: id ? { id, unreadNotificationCount: 0 } : null,
    isLoading: false,
  });
}

function setRegistered(data: TourProgressQuery) {
  useGraphqlQuery.mockReturnValue({ status: "success", data });
}

const press = (name: string) =>
  act(async () => screen.getByRole("button", { name }).click());

const guide = () => screen.queryByRole("region", { name: "はじめてガイド" });

beforeEach(() => {
  vi.resetAllMocks();
  usePathname.mockReturnValue("/cats");
  setViewer("user-1");
  setRegistered(NOTHING);
});

afterEach(() => {
  // biome-ignore lint/suspicious/noDocumentCookie: テストの後始末
  document.cookie = serializeTourCookie(null);
});

describe("TourGuideLoader", () => {
  it("Cookie がなければ、何も出さず、登録したものも読まない", () => {
    const { container } = renderWithRouter(<TourGuideLoader />);

    expect(container).toBeEmptyDOMElement();
    expect(useGraphqlQuery).toHaveBeenLastCalledWith(
      expect.anything(),
      {},
      { allowsGuest: true, enabled: false },
    );
  });

  it("別のユーザーの Cookie では、何も出さない", () => {
    setCookie("household", "user-2");
    expect(
      renderWithRouter(<TourGuideLoader />).container,
    ).toBeEmptyDOMElement();
  });

  it("家がなければ家の作成を案内し、先へは進めない", () => {
    setCookie("food");
    renderWithRouter(<TourGuideLoader />);

    expect(guide()).toHaveTextContent("ステップ 1 / 4");
    expect(screen.queryByRole("button", { name: /次へ|スキップ/ })).toBeNull();
  });

  it("次へ進むと、すぐに次のステップを出し、まだ登録していなければ登録画面へ移る", async () => {
    setCookie("household");
    setRegistered(HOUSEHOLD_ONLY);
    renderWithRouter(<TourGuideLoader />);

    await press("次へ：ねこの登録");
    expect(guide()).toHaveTextContent("ステップ 2 / 4");
    expect(push).toHaveBeenCalledExactlyOnceWith("/cats/new?householdId=home");
    expect(readCookie()).toContain("user-1:cat");
  });

  it("次のステップが登録済みなら、今のページのまま進む", async () => {
    setCookie("household");
    setRegistered(ALL);
    renderWithRouter(<TourGuideLoader />);

    await press("次へ：ねこの登録");
    expect(guide()).toHaveTextContent("ステップ 2 / 4");
    expect(push).not.toHaveBeenCalled();
  });

  it("やめると、パネルと Cookie を消す", async () => {
    setCookie("household");
    renderWithRouter(<TourGuideLoader />);

    await press("ガイドをやめる");
    expect(guide()).toBeNull();
    expect(document.cookie).toBe("");
  });

  it("ウェルカムモーダルで「もっていない」を選ぶと、ねこ一覧でガイドをはじめる", async () => {
    setCookie("welcome");
    renderWithRouter(<TourGuideLoader />);

    await press("もっていない");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(guide()).toHaveTextContent("ステップ 1 / 4");
    expect(push).toHaveBeenCalledExactlyOnceWith("/cats");
  });
});

describe("TourStartCard", () => {
  it("ログインしていないとき・すべて登録済みのときは出さない", () => {
    setRegistered(ALL);
    const { container, rerender } = renderWithRouter(<TourStartCard />);
    expect(container).toBeEmptyDOMElement();

    setViewer(null);
    setRegistered(NOTHING);
    rerender(<TourStartCard />);
    expect(container).toBeEmptyDOMElement();
  });

  it("まだ登録していない最初のステップから、ガイドを出してはじめる", async () => {
    setRegistered(HOUSEHOLD_ONLY);
    renderWithRouter(
      <>
        <TourGuideLoader />
        <TourStartCard />
      </>,
    );
    expect(screen.queryByText("ステップ 2 / 4")).toBeNull();

    await press("ガイドをはじめる");
    expect(screen.getByText("ステップ 2 / 4")).toBeVisible();
    expect(push).toHaveBeenCalledExactlyOnceWith("/cats/new?householdId=home");
  });
});
