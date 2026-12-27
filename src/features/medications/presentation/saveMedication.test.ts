import { expect, it, vi } from "vitest";
import { saveMedication } from "./saveMedication";
import { saveMedicationDose } from "./saveMedicationDose";

function formData(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) {
    data.set(name, value);
  }
  return data;
}

it("服薬予定の空にした項目は、null で送る", async () => {
  const save = vi.fn(async () => ({
    record: { id: "medication-1" },
    mediaError: null,
  }));

  await saveMedication(
    formData({
      symptomId: "",
      name: "抗生剤",
      doseAmount: "1錠",
      dosesPerDay: "2",
      startDate: "2026-12-01",
      endDate: "",
      hospitalVisitId: "",
    }),
    save,
  );

  expect(save).toHaveBeenCalledWith({
    symptomId: null,
    name: "抗生剤",
    doseAmount: "1錠",
    dosesPerDay: 2,
    startDate: "2026-12-01",
    endDate: null,
    hospitalVisitId: null,
    mediaAssetIds: undefined,
  });
});

it("投薬できたのチェックを外して保存すると、false で送る", async () => {
  const save = vi.fn(async () => undefined);
  const values = {
    occurredDate: "2026-12-27",
    occurredTime: "08:00",
    memo: "",
  };

  const state = await saveMedicationDose("/doses", formData(values), save);
  await saveMedicationDose(
    "/doses",
    formData({ ...values, wasAdministered: "on" }),
    save,
  );

  expect(state).toEqual({ redirectTo: "/doses" });
  expect(save.mock.calls).toEqual([
    [{ ...values, memo: null, wasAdministered: false }],
    [{ ...values, memo: null, wasAdministered: true }],
  ]);
});
