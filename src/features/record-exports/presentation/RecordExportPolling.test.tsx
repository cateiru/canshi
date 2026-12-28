import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  RECORD_EXPORT_POLLING_INTERVAL_MS,
  RecordExportPolling,
} from "./RecordExportPolling";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("RecordExportPolling", () => {
  it("1 秒ごとに読み直す。前の読み直しが終わるまでは、次を始めない", async () => {
    let finish = () => {};
    const reload = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    render(<RecordExportPolling reload={reload} />);

    expect(reload).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(RECORD_EXPORT_POLLING_INTERVAL_MS);
    expect(reload).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(RECORD_EXPORT_POLLING_INTERVAL_MS * 3);
    expect(reload).toHaveBeenCalledTimes(1);

    finish();
    await vi.advanceTimersByTimeAsync(RECORD_EXPORT_POLLING_INTERVAL_MS);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it("処理中の出力がなくなって外れたら、読み直しをやめる", async () => {
    const reload = vi.fn(async () => {});
    const { unmount } = render(<RecordExportPolling reload={reload} />);

    await vi.advanceTimersByTimeAsync(RECORD_EXPORT_POLLING_INTERVAL_MS);
    unmount();
    await vi.advanceTimersByTimeAsync(RECORD_EXPORT_POLLING_INTERVAL_MS * 3);
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
