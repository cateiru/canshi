import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  watchScrollbarWidth,
  watchScrollbarWidthScript,
} from "./scrollbarWidth";

/** jsdom は描画しないため、画面の幅と <html> の幅を差し替える */
function mockWidths(innerWidth: number, rootWidth: number) {
  vi.spyOn(window, "innerWidth", "get").mockReturnValue(innerWidth);
  vi.spyOn(document.documentElement, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 0, rootWidth, 0),
  );
}

function scrollbarWidth() {
  return document.documentElement.style.getPropertyValue("--scrollbar-width");
}

describe.each([
  {
    name: "メインアプリの <script>",
    // <head> の <script> と同じく、モジュールの外で実行する
    start: () => new Function(watchScrollbarWidthScript)(),
  },
  { name: "管理画面の関数", start: watchScrollbarWidth },
])("$name のスクロールバー幅", ({ start }) => {
  let resizeTarget: EventTarget;

  beforeEach(() => {
    resizeTarget = new EventTarget();
    vi.spyOn(window, "addEventListener").mockImplementation(
      resizeTarget.addEventListener.bind(resizeTarget),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.documentElement.style.removeProperty("--scrollbar-width");
  });

  it("スクロールバーのために空けた幅を --scrollbar-width に入れる", () => {
    mockWidths(1280, 1265);

    start();

    expect(scrollbarWidth()).toBe("15px");
  });

  it("画面の大きさが変わったら測り直す", () => {
    mockWidths(1280, 1265);
    start();

    mockWidths(390, 390);
    resizeTarget.dispatchEvent(new Event("resize"));

    expect(scrollbarWidth()).toBe("0px");
  });

  it("画面の幅のほうが狭いとき（スマートフォンで拡大したときなど）は 0px にする", () => {
    mockWidths(200, 390);

    start();

    expect(scrollbarWidth()).toBe("0px");
  });
});
