import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithRouter } from "@/features/navigation/testing/renderWithRouter";
import { RECORD_PAGE_SIZE } from "@/features/shared/pagination";
import { parseCursorPage } from "./cursorPage";
import { GraphqlPagination } from "./GraphqlPagination";

const replace = vi.fn();
const router = { replace };
vi.mock("@/features/navigation/router", () => ({ useRouter: () => router }));

const MIDDLE = {
  hasNextPage: true,
  hasPreviousPage: true,
  startCursor: "start",
  endCursor: "end",
};
const EMPTY = {
  hasNextPage: false,
  hasPreviousPage: true,
  startCursor: null,
  endCursor: null,
};
const FIRST = { ...MIDDLE, hasPreviousPage: false };

const renderPagination = (
  props: Partial<Parameters<typeof GraphqlPagination>[0]>,
) =>
  renderWithRouter(
    <GraphqlPagination
      basePath="/records"
      page={{}}
      count={RECORD_PAGE_SIZE}
      pageInfo={MIDDLE}
      isPrevious={false}
      {...props}
    />,
  );

beforeEach(() => {
  replace.mockReset();
});

describe("GraphqlPagination", () => {
  it("読んだページの端から、前後のページへリンクする", () => {
    renderPagination({ page: { after: "x" } });

    expect(screen.getByRole("link", { name: "前のページ" })).toHaveAttribute(
      "href",
      "/records?before=start",
    );
    expect(screen.getByRole("link", { name: "次のページ" })).toHaveAttribute(
      "href",
      "/records?after=end",
    );
    expect(replace).not.toHaveBeenCalled();
  });

  it("絞り込みの付いた URL では、絞り込みを残す", () => {
    renderPagination({ basePath: "/records?ym=2026-12", page: { after: "x" } });

    expect(screen.getByRole("link", { name: "次のページ" })).toHaveAttribute(
      "href",
      "/records?ym=2026-12&after=end",
    );
  });

  it("指定した位置に記録がなくなっていたら、先頭のページへ移る", () => {
    renderPagination({ page: { after: "x" }, count: 0, pageInfo: EMPTY });

    expect(replace).toHaveBeenCalledWith("/records");
  });

  it("戻った先頭のページが 1 ページ分に足りなければ、先頭のページを読み直す", () => {
    renderPagination({ page: { before: "x" }, count: 3, pageInfo: FIRST });

    expect(replace).toHaveBeenCalledWith("/records");
  });

  it.each([
    [
      "先頭のページに記録がない",
      { count: 0, pageInfo: { ...EMPTY, hasPreviousPage: false } },
    ],
    [
      "1 ページ分ある先頭のページへ戻った",
      { page: { before: "x" }, pageInfo: FIRST },
    ],
    [
      "前のページの内容を表示して読み込んでいる",
      { page: { after: "x" }, count: 0, pageInfo: EMPTY, isPrevious: true },
    ],
  ])("%sときは、移らない", (_name, props) => {
    renderPagination(props);

    expect(replace).not.toHaveBeenCalled();
  });
});

it("URL の位置を読み、両方あれば after を使う", () => {
  expect(parseCursorPage({})).toEqual({});
  expect(parseCursorPage({ after: "" })).toEqual({});
  expect(parseCursorPage({ before: ["a", "b"] })).toEqual({ before: "a" });
  expect(parseCursorPage({ after: "a", before: "b" })).toEqual({ after: "a" });
});
