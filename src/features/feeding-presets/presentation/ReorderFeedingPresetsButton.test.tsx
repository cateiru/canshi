import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { FeedingPresetView } from "./feedingPresetView";
import { ReorderFeedingPresetsButton } from "./ReorderFeedingPresetsButton";

const addToast = vi.hoisted(() => vi.fn());
vi.mock("@/components/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/ui")>()),
  addToast,
}));

beforeEach(() => {
  vi.clearAllMocks();
});

const PRESETS = ["朝", "昼", "夜"].map(
  (name): FeedingPresetView => ({
    id: name,
    name,
    mode: "strict",
    givenAmountRate: null,
    leftoverRate: null,
    items: [],
  }),
);

function openDialog(onReorder = vi.fn(async () => true)) {
  render(
    <ReorderFeedingPresetsButton presets={PRESETS} onReorder={onReorder} />,
  );
  fireEvent.click(screen.getByRole("button", { name: "並べ替える" }));
  return {
    onReorder,
    dialog: within(
      screen.getByRole("dialog", { name: "プリセットの並べ替え" }),
    ),
  };
}

const press = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));

describe("ReorderFeedingPresetsButton", () => {
  it("動かした順番を、「保存する」を押したときに 1 回だけ送る", async () => {
    const { onReorder, dialog } = openDialog();
    press("「夜」を上へ");
    press("「夜」を上へ");
    press("「朝」を下へ");

    expect(
      dialog.getAllByRole("listitem").map((row) => row.textContent),
    ).toEqual(["夜", "昼", "朝"]);
    expect(dialog.getByRole("status")).toHaveTextContent(
      "「朝」を3件中3番目に移動しました",
    );
    expect(onReorder).not.toHaveBeenCalled();

    press("保存する");
    await waitFor(() =>
      expect(addToast).toHaveBeenCalledWith({
        title: "プリセットを並べ替えました",
        color: "success",
      }),
    );
    expect(onReorder.mock.calls).toEqual([[["夜", "昼", "朝"]]]);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("続けて動かせるよう、動かしたプリセットのボタンにフォーカスを残す。端では反対向きに移す", () => {
    openDialog();
    expect(screen.getByRole("button", { name: "「朝」を上へ" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "「夜」を下へ" })).toBeDisabled();

    press("「夜」を上へ");
    expect(screen.getByRole("button", { name: "「夜」を上へ" })).toHaveFocus();
    press("「夜」を上へ");
    expect(screen.getByRole("button", { name: "「夜」を下へ" })).toHaveFocus();
  });

  it("保存できなかったときは、並べ替えた順番のままダイアログを閉じない", async () => {
    const { dialog } = openDialog(vi.fn(async () => false));
    press("「朝」を下へ");
    await act(async () => press("保存する"));

    expect(dialog.getByRole("button", { name: "保存する" })).toBeEnabled();
    expect(
      dialog.getAllByRole("listitem").map((row) => row.textContent),
    ).toEqual(["昼", "朝", "夜"]);
    expect(addToast).not.toHaveBeenCalled();
  });

  it("キャンセルすると保存せず、次に開いたときは今の順番から始める", () => {
    const { onReorder } = openDialog();
    press("「朝」を下へ");
    press("キャンセル");
    expect(onReorder).not.toHaveBeenCalled();

    press("並べ替える");
    expect(
      screen.getAllByRole("listitem").map((row) => row.textContent),
    ).toEqual(["朝", "昼", "夜"]);
  });
});
