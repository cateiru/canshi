import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { ShampooIcon, SymptomIcon } from "../RecordIcons/RecordIcons";
import { HighlightCard } from "./HighlightCard";

const TEXT = "前回のシャンプーから、44日たちました。";

it("移る先があれば、文をリンクにする", () => {
  render(
    <HighlightCard
      records={[{ name: "シャンプー", icon: ShampooIcon }]}
      text={TEXT}
      href="/shampoo"
    >
      グラフ
    </HighlightCard>,
  );

  expect(screen.getByRole("link", { name: TEXT })).toHaveAttribute(
    "href",
    "/shampoo",
  );
  expect(screen.getByRole("article")).toHaveTextContent(
    `シャンプー${TEXT}グラフ`,
  );
});

it("移る先がなければ、リンクにせず右矢印も出さない", () => {
  const { container } = render(
    <HighlightCard
      records={[{ name: "シャンプー", icon: ShampooIcon }]}
      text={TEXT}
    />,
  );

  expect(screen.getByText(TEXT)).toBeInTheDocument();
  expect(screen.queryByRole("link")).not.toBeInTheDocument();
  // 記録のアイコンだけ
  expect(container.querySelectorAll("svg")).toHaveLength(1);
});

it("2 つの記録をまたぐときは、両方のアイコンと名前を並べる", () => {
  const { container } = render(
    <HighlightCard
      records={[
        { name: "シャンプー", icon: ShampooIcon },
        { name: "症状", icon: SymptomIcon },
      ]}
      text={TEXT}
    />,
  );

  expect(screen.getByText("シャンプーと症状")).toBeInTheDocument();
  expect(container.querySelectorAll("svg")).toHaveLength(2);
});
