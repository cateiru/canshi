import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { startTransition } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithRouter } from "@/features/navigation/testing/renderWithRouter";
import { FeedingPresetGroup } from "./FeedingPresetGroup";
import type { FeedingPresetView } from "./feedingPresetView";

const addToast = vi.hoisted(() => vi.fn());
vi.mock("@/components/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/ui")>()),
  addToast,
}));

// jsdom には要素の位置がなく、つかんで動かせないため、先頭を最後へ動かすボタンに置き換える。
// 実際につかんで動かすところは E2E（e2e/app/feeding-presets.spec.ts）で確かめる。
// dnd-kit は、離したときの処理を startTransition の中で呼ぶため、それも揃える
vi.mock("./ReorderableFeedingPresets", () => ({
  ReorderableFeedingPresets: ({
    presets,
    onChange,
    isDisabled,
  }: {
    presets: FeedingPresetView[];
    onChange: (
      update: (presets: FeedingPresetView[]) => FeedingPresetView[],
    ) => void;
    isDisabled: boolean;
  }) => (
    <>
      {presets.map(({ id, name }) => (
        <h2 key={id}>{name}</h2>
      ))}
      <button
        type="button"
        disabled={isDisabled}
        onClick={() =>
          startTransition(() =>
            onChange((current) => [...current.slice(1), current[0]]),
          )
        }
      >
        先頭を最後へ
      </button>
    </>
  ),
}));

beforeEach(() => {
  vi.clearAllMocks();
});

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

function renderGroup({
  presets = PRESETS,
  onReorder = vi.fn(async (_ids: string[]) => true),
} = {}) {
  renderWithRouter(
    <FeedingPresetGroup
      presets={presets}
      onDelete={vi.fn(async () => true)}
      onReorder={onReorder}
    />,
  );
  return onReorder;
}

const press = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));
const names = () =>
  screen.getAllByRole("heading", { level: 2 }).map((it) => it.textContent);

describe("FeedingPresetGroup", () => {
  it("並べ替えた順番を、「完了」を押したときに 1 回だけ送る", async () => {
    const onReorder = renderGroup();
    press("並べ替える");
    press("先頭を最後へ");
    press("先頭を最後へ");
    expect(names()).toEqual(["夜", "朝", "昼"]);
    expect(onReorder).not.toHaveBeenCalled();

    press("完了");
    await waitFor(() =>
      expect(addToast).toHaveBeenCalledWith({
        title: "プリセットを並べ替えました",
        color: "success",
      }),
    );
    expect(onReorder.mock.calls).toEqual([[["id-夜", "id-朝", "id-昼"]]]);
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "並べ替える" })).toBeEnabled(),
    );
  });

  it("動かした直後で、まだ描き直していないうちに「完了」を押しても、動かした順番を送る", async () => {
    const onReorder = renderGroup();
    press("並べ替える");
    const move = screen.getByRole("button", { name: "先頭を最後へ" });
    const finish = screen.getByRole("button", { name: "完了" });
    await act(async () => {
      move.click();
      finish.click();
    });

    expect(onReorder.mock.calls).toEqual([[["id-昼", "id-夜", "id-朝"]]]);
  });

  it("並べ替えているあいだは、編集・削除のボタンを出さない", () => {
    renderGroup();
    expect(screen.getAllByRole("link", { name: "編集する" })).toHaveLength(3);
    expect(screen.getAllByRole("button", { name: "削除する" })).toHaveLength(3);

    press("並べ替える");
    expect(screen.queryByRole("link", { name: "編集する" })).toBeNull();
    expect(screen.queryByRole("button", { name: "削除する" })).toBeNull();
  });

  it("保存しているあいだは動かせず、保存できなかったときは並べ替えた順番のまま続けられる", async () => {
    let finish = (_isSaved: boolean) => {};
    renderGroup({
      onReorder: vi.fn(
        () =>
          new Promise<boolean>((resolve) => {
            finish = resolve;
          }),
      ),
    });
    press("並べ替える");
    press("先頭を最後へ");
    press("完了");
    expect(screen.getByRole("button", { name: "保存中..." })).toBeDisabled();
    expect(screen.getByRole("button", { name: "キャンセル" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "先頭を最後へ" })).toBeDisabled();

    await act(async () => finish(false));
    expect(screen.getByRole("button", { name: "完了" })).toBeEnabled();
    expect(names()).toEqual(["昼", "夜", "朝"]);
    expect(addToast).not.toHaveBeenCalled();
  });

  it("キャンセルすると、保存せずに元の順番へ戻す", () => {
    const onReorder = renderGroup();
    press("並べ替える");
    press("先頭を最後へ");
    press("キャンセル");

    expect(names()).toEqual(["朝", "昼", "夜"]);
    expect(onReorder).not.toHaveBeenCalled();
  });

  it("順番が変わっていなければ、送らずに終える", () => {
    const onReorder = renderGroup();
    press("並べ替える");
    press("完了");

    expect(screen.getByRole("button", { name: "並べ替える" })).toBeEnabled();
    expect(onReorder).not.toHaveBeenCalled();
  });

  it("プリセットが 1 つなら、「並べ替える」を出さない", () => {
    renderGroup({ presets: PRESETS.slice(0, 1) });
    expect(screen.queryByRole("button", { name: "並べ替える" })).toBeNull();
  });
});
