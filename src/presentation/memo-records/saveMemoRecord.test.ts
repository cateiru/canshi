import { describe, expect, it, vi } from "vitest";
import { saveMemoRecord } from "./saveMemoRecord";

function memoForm(values: Record<string, string | string[]>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) {
    for (const entry of [value].flat()) {
      data.append(name, entry);
    }
  }
  return data;
}

const saved = { record: { id: "memo-1" }, mediaError: null };

describe("saveMemoRecord", () => {
  it("付けたラベルを、もうあるものは ID も付けて送る", async () => {
    const save = vi.fn(async () => saved);

    await saveMemoRecord(
      memoForm({
        content: "よく寝ていた",
        hasDate: "on",
        recordedDate: "2026-12-27",
        recordedTime: "10:00",
        labels: [
          JSON.stringify({ id: "label-1", name: "病院" }),
          JSON.stringify({ id: null, name: "お昼寝" }),
        ],
      }),
      save,
    );

    expect(save).toHaveBeenCalledWith({
      recordedDate: "2026-12-27",
      recordedTime: "10:00",
      content: "よく寝ていた",
      labels: [
        { id: "label-1", name: "病院" },
        { id: null, name: "お昼寝" },
      ],
      mediaAssetIds: undefined,
    });
  });

  it("日付を残さないメモは、日付・時刻を null で、付けていないラベルは空で送る", async () => {
    const save = vi.fn(async () => saved);

    await saveMemoRecord(memoForm({ content: "よく寝ていた" }), save);

    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        recordedDate: null,
        recordedTime: null,
        labels: [],
      }),
    );
  });

  it("本文がなければ送らず、項目のエラーにする", async () => {
    const save = vi.fn(async () => saved);

    const state = await saveMemoRecord(memoForm({ content: " " }), save);

    expect(save).not.toHaveBeenCalled();
    expect(state.fieldErrors?.content).toEqual(["メモを入力してください"]);
  });
});
