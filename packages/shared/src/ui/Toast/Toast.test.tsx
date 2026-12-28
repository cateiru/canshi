import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { addToast, ToastRegionRoot, toastQueue } from "./Toast";

describe("Toast", () => {
  afterEach(() => {
    act(() => {
      toastQueue.clear();
    });
  });

  it("addToast で追加した内容を表示する", () => {
    render(<ToastRegionRoot />);

    act(() => {
      addToast({ title: "保存しました" });
    });

    expect(screen.getByText("保存しました")).toBeInTheDocument();
  });

  it("閉じるボタンでトーストが消える", () => {
    render(<ToastRegionRoot />);

    act(() => {
      addToast({ title: "保存しました" });
    });

    act(() => {
      screen.getByRole("button", { name: "閉じる" }).click();
    });

    expect(screen.queryByText("保存しました")).not.toBeInTheDocument();
  });

  describe("出し入れの動き", () => {
    type StubOptions = {
      /** 種類（types）を付けられるブラウザか */
      supportsTypes?: boolean;
      /** ほかの View Transition の途中か */
      active?: boolean;
      /** 視差効果を減らす設定か */
      reducedMotion?: boolean;
    };

    function stubViewTransition({
      supportsTypes = true,
      active = false,
      reducedMotion = false,
    }: StubOptions = {}) {
      vi.stubGlobal(
        "ViewTransition",
        supportsTypes
          ? class {
              get types() {
                return new Set<string>();
              }
            }
          : class {},
      );
      const startViewTransition = vi.fn(
        (options: StartViewTransitionOptions) => {
          options.update?.();
          return {} as ViewTransition;
        },
      );
      Object.defineProperty(document, "startViewTransition", {
        configurable: true,
        value: startViewTransition,
      });
      Object.defineProperty(document, "activeViewTransition", {
        configurable: true,
        value: active ? {} : null,
      });
      Object.defineProperty(window, "matchMedia", {
        configurable: true,
        value: vi.fn(() => ({ matches: reducedMotion })),
      });
      return startViewTransition;
    }

    afterEach(() => {
      vi.unstubAllGlobals();
      const target = document as unknown as Record<string, unknown>;
      delete target.startViewTransition;
      delete target.activeViewTransition;
      delete (window as unknown as Record<string, unknown>).matchMedia;
    });

    it("出すときと消すときに、種類を付けた View Transition の中で表示を切り替える", () => {
      const startViewTransition = stubViewTransition();
      render(<ToastRegionRoot />);

      act(() => {
        addToast({ title: "保存しました" });
      });

      expect(startViewTransition).toHaveBeenCalledTimes(1);
      expect(startViewTransition).toHaveBeenCalledWith(
        expect.objectContaining({ types: ["toast"] }),
      );
      expect(screen.getByText("保存しました")).toBeInTheDocument();

      act(() => {
        screen.getByRole("button", { name: "閉じる" }).click();
      });

      expect(startViewTransition).toHaveBeenCalledTimes(2);
      expect(screen.queryByText("保存しました")).not.toBeInTheDocument();
    });

    it.each<[string, StubOptions]>([
      ["視差効果を減らす設定のとき", { reducedMotion: true }],
      ["ほかの View Transition の途中のとき", { active: true }],
      ["種類を付けられないブラウザのとき", { supportsTypes: false }],
    ])("%sは動かさずに表示を切り替える", (_, options) => {
      const startViewTransition = stubViewTransition(options);
      render(<ToastRegionRoot />);

      act(() => {
        addToast({ title: "保存しました" });
      });

      expect(startViewTransition).not.toHaveBeenCalled();
      expect(screen.getByText("保存しました")).toBeInTheDocument();
    });
  });
});
