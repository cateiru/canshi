import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GraphqlProvider } from "@/features/graphql/presentation/client/GraphqlProvider";
import { useLinkableHospitalVisits } from "./HospitalVisitLinkField";

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  useRouter: () => ({ refresh: vi.fn() }),
}));

const visit = {
  __typename: "HospitalVisit",
  id: "visit-1",
  visitedDate: "2026-09-15",
  visitedTime: "10:00",
  reason: "健診",
  cat: { __typename: "Cat", id: "cat-1", name: "たま" },
  expense: null,
};
const fetchMock =
  vi.fn<(url: string, init: RequestInit) => Promise<Response>>();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const renderVisits = (date: string, enabled = true) =>
  renderHook(
    () =>
      useLinkableHospitalVisits({
        householdId: "house-1",
        date,
        expenseId: "expense-1",
        enabled,
      }),
    {
      wrapper: ({ children }) => (
        <GraphqlProvider userId="user-1">{children}</GraphqlProvider>
      ),
    },
  );

describe("useLinkableHospitalVisits", () => {
  it("取得に失敗したら候補なしと区別し、読み込み直せる", async () => {
    fetchMock.mockImplementation(async () =>
      Response.json({
        data: null,
        errors: [
          { message: "混み合っています", extensions: { code: "RATE_LIMITED" } },
        ],
      }),
    );
    const { result } = renderVisits("2026-09-15");
    expect(result.current.status).toBe("loading");

    await vi.waitFor(() => expect(result.current.status).toBe("error"));
    const state = result.current;
    if (state.status !== "error") throw new Error("unreachable");
    fetchMock.mockImplementation(async () =>
      Response.json({ data: { linkableHospitalVisits: [visit] } }),
    );
    act(() => state.retry());

    await vi.waitFor(() =>
      expect(result.current).toMatchObject({
        status: "loaded",
        visits: [{ id: "visit-1", cat: { name: "たま" } }],
      }),
    );
  });

  it("カテゴリが「病院」以外のあいだと、支出日が空のあいだは読まない", async () => {
    const other = renderVisits("2026-09-15", false);
    const empty = renderVisits("");
    await act(async () => {});

    expect(other.result.current.status).toBe("loading");
    expect(empty.result.current).toEqual({ status: "loaded", visits: [] });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
