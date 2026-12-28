import { screen, within } from "@testing-library/react";
import { LuFileText } from "react-icons/lu";
import { expect, it } from "vitest";
import { renderWithRouter } from "@/features/navigation/testing/renderWithRouter";
import { revised } from "./document";
import { LegalDocumentView } from "./LegalDocumentView";

it("改定でまるごと消した項・号は、本文に空の行を残さない", () => {
  renderWithRouter(
    <LegalDocumentView
      title="規約"
      icon={LuFileText}
      preamble="前文"
      numbering="article"
      enactedOn="2026-01-01"
      callbackUrl="/"
      sections={[
        {
          id: "section",
          title: "条",
          clauses: [
            revised({ removed: "消した項" }),
            "残る項",
            {
              lead: "次のとおり。",
              items: [revised({ removed: "消した号" }), "残る号"],
            },
            {
              lead: revised({ removed: "消した項の文" }),
              items: [revised({ removed: "消した項の号" })],
            },
          ],
        },
      ]}
    />,
  );

  const section = screen.getByRole("region", { name: "第1条（条）" });
  expect(
    within(section)
      .getAllByRole("listitem")
      .map((item) => item.textContent),
  ).toEqual(["残る項", "次のとおり。残る号", "残る号"]);
});
