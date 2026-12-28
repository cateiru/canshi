import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CursorPagination } from "./CursorPagination";

describe("CursorPagination", () => {
  it("リンク先のあるほうだけを並べる", () => {
    const { rerender } = render(
      <CursorPagination previousHref="/a" nextHref="/b" />,
    );
    expect(screen.getByRole("link", { name: "前のページ" })).toHaveAttribute(
      "href",
      "/a",
    );
    expect(screen.getByRole("link", { name: "次のページ" })).toHaveAttribute(
      "href",
      "/b",
    );

    rerender(<CursorPagination nextHref="/b" />);
    expect(screen.queryByRole("link", { name: "前のページ" })).toBeNull();
    expect(screen.getByRole("link", { name: "次のページ" })).toBeVisible();
  });

  it("前後のページがなければ何も表示しない", () => {
    const { container } = render(<CursorPagination />);

    expect(container).toBeEmptyDOMElement();
  });
});
