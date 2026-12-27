import { describe, expect, it } from "vitest";
import { archivedFoodProductsOf } from "./feedingRecordFormView";
import type { FeedingRecordFormValuesFragment } from "./feedingRecords.generated";

type Item = FeedingRecordFormValuesFragment["items"][number];

function item(
  id: string,
  product: { archivedAt: string | null; householdId?: string } | null,
): Item {
  return {
    id: `item-${id}`,
    foodProductId: id,
    givenAmountG: 20,
    leftoverAmountG: 0,
    givenAmountLevel: null,
    leftoverLevel: null,
    baseAmount: null,
    foodProduct: product && {
      id,
      name: id,
      amountUnit: "G",
      packageAmountG: 500,
      packageUnit: null,
      archivedAt: product.archivedAt,
      image: null,
      household: { id: product.householdId ?? "house-1" },
    },
  };
}

describe("archivedFoodProductsOf", () => {
  it("記録が使っている保管庫の商品だけを、重複なしで返す。ほかの家の商品は含まない", () => {
    const archivedAt = "2026-10-05T00:00:00Z";
    const products = archivedFoodProductsOf(
      {
        id: "record",
        occurredDate: "2026-10-01",
        occurredTime: "08:00",
        mode: "STRICT",
        givenAmountRate: null,
        leftoverRate: null,
        memo: null,
        items: [
          item("active", { archivedAt: null }),
          item("archived", { archivedAt }),
          item("archived", { archivedAt }),
          item("other-household", { archivedAt, householdId: "house-2" }),
          // 所属していない家の商品は、サーバーが返さない
          item("not-visible", null),
        ],
      },
      "house-1",
    );

    expect(products).toEqual([
      {
        id: "archived",
        name: "archived",
        amountUnit: "g",
        packageAmountG: 500,
        packageUnit: null,
        isArchived: true,
        thumbnailUrl: undefined,
      },
    ]);
  });
});
