import { expect, it, vi } from "vitest";
import { saveBrushingRecord } from "./saveBrushingRecord";

function formData(values: Record<string, string>) {
  const data = new FormData();
  for (const [name, value] of Object.entries({
    performedDate: "2026-12-27",
    performedTime: "21:00",
    durationMinutes: "",
    shedAmount: "",
    memo: "",
    ...values,
  })) {
    data.set(name, value);
  }
  return data;
}

it("入力した値を GraphQL の値にし、空にした項目は null で送る", async () => {
  const save = vi.fn(async () => {});

  const state = await saveBrushingRecord(
    "cat-1",
    formData({ durationMinutes: "10", shedAmount: "more", hasMats: "on" }),
    save,
  );
  await saveBrushingRecord("cat-1", formData({}), save);

  const common = { performedDate: "2026-12-27", performedTime: "21:00" };
  expect(save.mock.calls).toEqual([
    [
      {
        ...common,
        durationMinutes: 10,
        shedAmount: "MORE",
        hasMats: true,
        hasSkinIssue: false,
        memo: null,
      },
    ],
    [
      {
        ...common,
        durationMinutes: null,
        shedAmount: null,
        hasMats: false,
        hasSkinIssue: false,
        memo: null,
      },
    ],
  ]);
  expect(state).toEqual({ redirectTo: "/cats/cat-1/brushing-records" });
});

it("正しくない値は送らず、項目ごとのエラーを返す", async () => {
  const save = vi.fn(async () => {});

  const state = await saveBrushingRecord(
    "cat-1",
    formData({ durationMinutes: "0" }),
    save,
  );

  expect(save).not.toHaveBeenCalled();
  expect(state.fieldErrors).toEqual({
    durationMinutes: ["時間は1分以上で入力してください"],
  });
});
