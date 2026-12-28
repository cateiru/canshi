import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderWithRouter } from "@/features/navigation/testing/renderWithRouter";
import { listReleaseNotes } from "@/features/release-notes/data";
import ReleaseNotesPage from "./page";

describe("ReleaseNotesPage", () => {
  it("release-notes.json の内容を表示する", () => {
    renderWithRouter(<ReleaseNotesPage />);

    const [latest] = listReleaseNotes();
    expect(
      screen.getByRole("heading", { name: "更新情報" }),
    ).toBeInTheDocument();
    // 規約の改定のお知らせのように、同じ題名のものがあるため、先頭（最新）の見出しを見る
    expect(screen.getAllByRole("heading", { level: 2 })[0]).toHaveTextContent(
      latest.title,
    );
    expect(screen.getByText(`v${latest.version}`)).toBeInTheDocument();
    expect(screen.getByText(latest.items[0])).toBeInTheDocument();
  });
});
