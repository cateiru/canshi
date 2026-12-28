import { beforeEach, expect, it, vi } from "vitest";
import { reloadOnStaleAssets } from "./staleAssets";

const reload = vi.fn();

beforeEach(() => {
  sessionStorage.clear();
  reload.mockClear();
  vi.stubGlobal("location", { ...window.location, reload });
});

const fail = () => {
  const event = new Event("vite:preloadError", { cancelable: true });
  window.dispatchEvent(event);
  return event;
};

it("前の版のファイルを読めなかったときは 1 回だけ読み直し、続けて失敗したら、エラーのまま画面に任せる", () => {
  vi.useFakeTimers();
  reloadOnStaleAssets();

  expect(fail().defaultPrevented).toBe(true);
  expect(reload).toHaveBeenCalledTimes(1);

  expect(fail().defaultPrevented).toBe(false);
  expect(reload).toHaveBeenCalledTimes(1);

  // しばらく後に、また新しい版がデプロイされたとき
  vi.advanceTimersByTime(60_000);
  fail();
  expect(reload).toHaveBeenCalledTimes(2);
  vi.useRealTimers();
});
