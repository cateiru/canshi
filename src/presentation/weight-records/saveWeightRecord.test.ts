import { expect, it, vi } from "vitest";
import { saveWeightRecord } from "./saveWeightRecord";

function formData(values: Record<string, string>) {
  const data = new FormData();
  for (const [name, value] of Object.entries({
    occurredDate: "2026-12-27",
    occurredTime: "08:00",
    bcs: "",
    memo: "",
    ...values,
  })) {
    data.set(name, value);
  }
  return data;
}

it("使わなかった体重の欄と空の項目は、編集で消えるよう null で送る", async () => {
  const save = vi.fn(async () => {});

  await saveWeightRecord(
    "cat-1",
    formData({
      inputMethod: "auto",
      combinedWeightKg: "60.5",
      humanWeightKg: "56",
    }),
    save,
  );
  await saveWeightRecord(
    "cat-1",
    formData({ inputMethod: "direct", catWeightKg: "4.5", bcs: "3" }),
    save,
  );

  const common = {
    occurredDate: "2026-12-27",
    occurredTime: "08:00",
    memo: null,
  };
  expect(save.mock.calls).toEqual([
    [
      {
        ...common,
        inputMethod: "AUTO",
        combinedWeightKg: 60.5,
        humanWeightKg: 56,
        catWeightKg: null,
        bcs: null,
      },
    ],
    [
      {
        ...common,
        inputMethod: "DIRECT",
        combinedWeightKg: null,
        humanWeightKg: null,
        catWeightKg: 4.5,
        bcs: 3,
      },
    ],
  ]);
});
