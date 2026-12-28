import { describe, expect, it, vi } from "vitest";
import {
  MEDIA_ASSET_IDS_FIELD,
  MEDIA_FIELD_MARKER,
} from "@/features/media/domain/formFields";
import { saveFoodProduct } from "./saveFoodProduct";

function productForm(values: Record<string, string | string[]> = {}): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries({
    name: "カリカリ",
    manufacturer: "",
    amountUnit: "g",
    kcalPer100g: "380",
    packageAmountG: "1500",
    packageUnit: "",
    nutritionType: "complete",
    textureType: "dry",
    targetBreed: "",
    ...values,
  })) {
    for (const entry of [value].flat()) {
      data.append(name, entry);
    }
  }
  return data;
}

const createSave = () =>
  vi.fn(async () => ({ foodProduct: { id: "food-1" }, mediaError: null }));

describe("saveFoodProduct", () => {
  it("選んだものを GraphQL の値にし、空にした項目は null で送る", async () => {
    const save = createSave();

    const state = await saveFoodProduct(
      productForm({ amountUnit: "ml", lifeStages: ["senior", "adult"] }),
      save,
    );

    expect(save).toHaveBeenCalledExactlyOnceWith({
      name: "カリカリ",
      manufacturer: null,
      amountUnit: "ML",
      kcalPer100g: 380,
      packageAmountG: 1500,
      packageUnit: null,
      nutritionType: "COMPLETE",
      textureType: "DRY",
      lifeStages: ["ADULT", "SENIOR"],
      targetBreed: null,
      imageId: undefined,
    });
    expect(state.savedRecordId).toBe("food-1");
  });

  it("画像を選んでいればその ID を、外したときは null を送る", async () => {
    const save = createSave();

    await saveFoodProduct(
      productForm({
        [MEDIA_FIELD_MARKER]: "1",
        [MEDIA_ASSET_IDS_FIELD]: "image-1",
      }),
      save,
    );
    expect(save).toHaveBeenLastCalledWith(
      expect.objectContaining({ imageId: "image-1" }),
    );

    await saveFoodProduct(productForm({ [MEDIA_FIELD_MARKER]: "1" }), save);
    expect(save).toHaveBeenLastCalledWith(
      expect.objectContaining({ imageId: null }),
    );
  });

  it("足りない項目があれば送らず、項目のエラーにする", async () => {
    const save = createSave();

    const state = await saveFoodProduct(productForm({ name: "" }), save);

    expect(save).not.toHaveBeenCalled();
    expect(state.fieldErrors?.name).toHaveLength(1);
  });
});
