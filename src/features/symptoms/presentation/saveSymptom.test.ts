import { expect, it, vi } from "vitest";
import { saveSymptom } from "./saveSymptom";

function formData(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) {
    data.set(name, value);
  }
  return data;
}

it("状態を GraphQL の値にし、空にした項目は null で送る", async () => {
  const save = vi.fn(async () => ({
    record: { id: "symptom-1" },
    mediaError: null,
  }));

  const state = await saveSymptom(
    formData({
      symptomType: "くしゃみ",
      onsetDate: "2026-12-27",
      onsetTime: "08:00",
      frequencyOrSeverity: "1日3回",
      status: "improving",
      hospitalVisitId: "",
      appetiteNote: "",
      energyNote: "",
      memo: "",
    }),
    save,
  );

  expect(state.savedRecordId).toBe("symptom-1");
  expect(save).toHaveBeenCalledWith({
    symptomType: "くしゃみ",
    onsetDate: "2026-12-27",
    onsetTime: "08:00",
    frequencyOrSeverity: "1日3回",
    status: "IMPROVING",
    hospitalVisitId: null,
    appetiteNote: null,
    energyNote: null,
    memo: null,
    mediaAssetIds: undefined,
  });
});
