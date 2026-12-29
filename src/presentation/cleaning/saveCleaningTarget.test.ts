import { expect, it, vi } from "vitest";
import { NOTIFY_TIME_NONE } from "@/domain/cleaning/targetSchema";
import { saveCleaningTarget } from "./saveCleaningTarget";

function targetForm(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) {
    data.set(name, value);
  }
  return data;
}

it("通知時刻を指定しない・有効にしない対象は、null と false を送る", async () => {
  const save = vi.fn(async () => {});

  const state = await saveCleaningTarget(
    "cat-1",
    targetForm({
      name: "トイレ",
      frequencyValue: "2",
      frequencyUnit: "months",
      notifyTime: NOTIFY_TIME_NONE,
    }),
    save,
  );

  expect(save).toHaveBeenCalledWith({
    name: "トイレ",
    frequencyValue: 2,
    frequencyUnit: "MONTHS",
    notifyTime: null,
    isActive: false,
  });
  expect(state).toEqual({ redirectTo: "/cats/cat-1/cleaning" });
});
