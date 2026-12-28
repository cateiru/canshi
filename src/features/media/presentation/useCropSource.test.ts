import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useCropSource } from "./useCropSource";

const { uploadPendingMedia, discardPendingMedia } = vi.hoisted(() => ({
  uploadPendingMedia: vi.fn(),
  discardPendingMedia: vi.fn(async (_assetId: string) => ({})),
}));
vi.mock("./upload", () => ({ uploadPendingMedia }));
vi.mock("./useDiscardPendingMedia", () => ({
  useDiscardPendingMedia: () => discardPendingMedia,
}));

/** このブラウザで HEIC を表示できるか */
let canDisplayHeic: boolean;

beforeEach(() => {
  canDisplayHeic = false;
  uploadPendingMedia.mockReset();
  uploadPendingMedia.mockResolvedValue({
    id: "draft-1",
    url: "/media/draft-1",
  });
  discardPendingMedia.mockClear();
  vi.stubGlobal(
    "Image",
    class {
      onload?: () => void;
      onerror?: () => void;
      set src(_: string) {
        queueMicrotask(() =>
          canDisplayHeic ? this.onload?.() : this.onerror?.(),
        );
      }
    },
  );
  URL.createObjectURL = vi.fn((file) => `blob:${(file as File).name}`);
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const heic = new File(["写真"], "IMG_0001.HEIC", { type: "" });
const render = (file: File | null) =>
  renderHook((props: { file: File | null }) => useCropSource(props.file), {
    initialProps: { file },
  });

describe("useCropSource", () => {
  it("ふつうの写真は、選んだファイルをそのまま使う", () => {
    const { result } = render(new File([""], "a.jpg", { type: "image/jpeg" }));
    expect(result.current).toEqual({ status: "ready", url: "blob:a.jpg" });
    expect(uploadPendingMedia).not.toHaveBeenCalled();
  });

  it("HEIC を表示できるブラウザでは、選んだファイルをそのまま使う", async () => {
    canDisplayHeic = true;
    const { result } = render(heic);
    await waitFor(() =>
      expect(result.current).toEqual({
        status: "ready",
        url: "blob:IMG_0001.HEIC",
      }),
    );
    expect(uploadPendingMedia).not.toHaveBeenCalled();
  });

  it("表示できないブラウザでは、サーバーで変換したものを使い、終わったら消す", async () => {
    const { result, rerender } = render(heic);
    expect(result.current).toEqual({ status: "converting" });
    await waitFor(() =>
      expect(result.current).toEqual({
        status: "ready",
        url: "/media/draft-1",
      }),
    );
    expect(discardPendingMedia).not.toHaveBeenCalled();

    rerender({ file: null });
    expect(result.current).toEqual({ status: "none" });
    expect(discardPendingMedia).toHaveBeenCalledWith("draft-1");
  });

  it("変換を待つ間にやめたら、後からできた下書きも消す", async () => {
    let finish = (_: unknown) => {};
    uploadPendingMedia.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const { result, rerender } = render(heic);
    await waitFor(() => expect(uploadPendingMedia).toHaveBeenCalled());
    rerender({ file: null });
    expect(uploadPendingMedia.mock.calls[0][1].signal.aborted).toBe(true);
    finish({ id: "draft-2", url: "/media/draft-2" });
    await waitFor(() =>
      expect(discardPendingMedia).toHaveBeenCalledWith("draft-2"),
    );
    expect(result.current).toEqual({ status: "none" });
  });

  it("変換できなかったら、理由を返す", async () => {
    uploadPendingMedia.mockRejectedValue(new Error("時間をおいて"));
    const { result } = render(heic);
    await waitFor(() =>
      expect(result.current).toEqual({
        status: "error",
        message: "時間をおいて",
      }),
    );
  });
});
