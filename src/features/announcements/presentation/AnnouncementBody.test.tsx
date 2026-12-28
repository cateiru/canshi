import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AnnouncementBody } from "./AnnouncementBody";

describe("AnnouncementBody", () => {
  it("本文をそのまま表示し、URL だけをリンクにする", () => {
    const body =
      "プライバシーポリシーを改定します。\n詳しくは https://canshi.app/privacy をご覧ください。<b>太字</b>";
    const { container } = render(<AnnouncementBody body={body} />);

    expect(container).toHaveTextContent(body, { normalizeWhitespace: false });
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(
      screen.getByRole("link", { name: "https://canshi.app/privacy" }),
    ).toHaveAttribute("href", "https://canshi.app/privacy");
    expect(container.querySelector("b")).toBeNull();
  });
});
