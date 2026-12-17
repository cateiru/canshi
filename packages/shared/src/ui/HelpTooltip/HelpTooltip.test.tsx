import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LinkProps } from "../Link/Link";
import { HelpTooltip } from "./HelpTooltip";

const RouterLink = (props: LinkProps) => (
  <a {...props} data-router-link="true" />
);

function renderTooltip() {
  render(
    <>
      <HelpTooltip
        aria-label="プリセットのヘルプ"
        label="「プリセット」とは？"
        href="/help/feeding-presets"
      />
      <button type="button">ほかのボタン</button>
    </>,
  );
}

const getTrigger = () =>
  screen.getByRole("button", { name: "プリセットのヘルプ" });
const queryLink = () =>
  screen.queryByRole("link", { name: "「プリセット」とは？" });

describe("HelpTooltip", () => {
  it("押すまでヘルプの名前を出さない", () => {
    renderTooltip();

    expect(getTrigger()).toHaveAttribute("aria-expanded", "false");
    expect(queryLink()).not.toBeInTheDocument();
  });

  it("押すとヘルプページへのリンクを出し、もう一度押すと閉じる", () => {
    renderTooltip();

    fireEvent.click(getTrigger());
    expect(getTrigger()).toHaveAttribute("aria-expanded", "true");
    expect(queryLink()).toHaveAttribute("href", "/help/feeding-presets");

    fireEvent.click(getTrigger());
    expect(getTrigger()).toHaveAttribute("aria-expanded", "false");
    expect(queryLink()).not.toBeInTheDocument();
  });

  it("キーボード・読み上げの操作で開くと、リンクへフォーカスを移す", () => {
    renderTooltip();

    // fireEvent.click はポインターを伴わないため、react-aria は読み上げの操作として扱う
    fireEvent.click(getTrigger());

    expect(queryLink()).toHaveFocus();
  });

  it("外側を押すと閉じ、吹き出しの中を押しても閉じない", () => {
    renderTooltip();
    fireEvent.click(getTrigger());

    fireEvent.pointerDown(queryLink() as HTMLElement);
    expect(queryLink()).toBeInTheDocument();

    fireEvent.pointerDown(screen.getByRole("button", { name: "ほかのボタン" }));
    expect(queryLink()).not.toBeInTheDocument();
  });

  it("Esc で閉じる", () => {
    renderTooltip();
    fireEvent.click(getTrigger());

    fireEvent.keyDown(document.body, { key: "Escape" });

    expect(queryLink()).not.toBeInTheDocument();
  });

  it("linkComponent で渡したリンクで描く", () => {
    render(
      <HelpTooltip
        aria-label="プリセットのヘルプ"
        label="「プリセット」とは？"
        href="/help/feeding-presets"
        linkComponent={RouterLink}
      />,
    );

    fireEvent.click(getTrigger());

    expect(queryLink()).toHaveAttribute("data-router-link", "true");
  });

  describe("マウスを乗せたとき", () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    const hover = (element: Element) =>
      fireEvent.pointerEnter(element, { pointerType: "mouse" });
    const leave = (element: Element) =>
      fireEvent.pointerLeave(element, { pointerType: "mouse" });
    const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

    it("乗せると開き、離すと少し待ってから閉じる", () => {
      renderTooltip();

      hover(getTrigger());
      expect(queryLink()).toBeInTheDocument();

      leave(getTrigger());
      wait(100);
      expect(queryLink()).toBeInTheDocument();
      wait(200);
      expect(queryLink()).not.toBeInTheDocument();
    });

    it("吹き出しへ移っても閉じず、吹き出しから離すと閉じる", () => {
      renderTooltip();
      hover(getTrigger());
      const content = queryLink()?.parentElement as HTMLElement;

      leave(getTrigger());
      hover(content);
      wait(1000);
      expect(queryLink()).toBeInTheDocument();

      leave(content);
      wait(300);
      expect(queryLink()).not.toBeInTheDocument();
    });

    it("乗せて開いたあとに押すと、離しても開いたままにする", () => {
      renderTooltip();
      hover(getTrigger());
      fireEvent.click(getTrigger());

      leave(getTrigger());
      wait(1000);

      expect(queryLink()).toBeInTheDocument();
    });
  });
});
