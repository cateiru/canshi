import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import type { FeedingPresetView } from "./feedingPresetView";
import { ReorderableFeedingPresets } from "./ReorderableFeedingPresets";

const PRESETS = ["朝", "昼", "夜"].map(
  (name): FeedingPresetView => ({
    id: `id-${name}`,
    name,
    mode: "strict",
    givenAmountRate: null,
    leftoverRate: null,
    items: [],
  }),
);

function List() {
  const [presets, setPresets] = useState(PRESETS);
  return (
    <ReorderableFeedingPresets
      presets={presets}
      onChange={setPresets}
      isDisabled={false}
    />
  );
}

const button = (name: string) => screen.getByRole("button", { name });
const names = () =>
  screen.getAllByRole("heading", { level: 2 }).map((it) => it.textContent);

// つかんで動かすところは、jsdom には要素の位置がないため、E2E（e2e/app/feeding-presets.spec.ts）で確かめる
describe("ReorderableFeedingPresets", () => {
  beforeEach(() => {
    // jsdom にないため、動きのないものとして扱う
    document.getAnimations = () => [];
    Element.prototype.getAnimations = () => [];
    render(<List />);
  });

  it("上下のボタンで 1 つずつ動かし、動かした先を読み上げる", () => {
    fireEvent.click(button("「夜」を上へ"));
    expect(names()).toEqual(["朝", "夜", "昼"]);
    expect(screen.getByText("「夜」を2番目に動かしました")).toBeInTheDocument();

    fireEvent.click(button("「朝」を下へ"));
    expect(names()).toEqual(["夜", "朝", "昼"]);
  });

  it("続けて押せるよう、押したボタンにフォーカスを残す。端では反対向きのボタンに移す", () => {
    fireEvent.click(button("「夜」を上へ"));
    expect(button("「夜」を上へ")).toHaveFocus();
    fireEvent.click(button("「夜」を上へ"));
    expect(button("「夜」を下へ")).toHaveFocus();
  });

  it("先頭は上へ、最後は下へ動かせない", () => {
    expect(button("「朝」を上へ")).toBeDisabled();
    expect(button("「朝」を下へ")).toBeEnabled();
    expect(button("「夜」を上へ")).toBeEnabled();
    expect(button("「夜」を下へ")).toBeDisabled();
  });
});
