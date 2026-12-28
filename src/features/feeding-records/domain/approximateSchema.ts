import { z } from "zod";
import {
  DEFAULT_APPROXIMATE_RATE,
  MAX_GIVEN_AMOUNT_RATE,
  MAX_LEFTOVER_RATE,
} from "./approximateAmounts";

/*
 * あいまいモードの基準量・増減率の入力の規則。ごはん記録とプリセットの両方で使う
 */

const emptyToUndefined = (value: unknown) =>
  value == null || (typeof value === "string" && value.trim() === "")
    ? undefined
    : value;

/**
 * 商品ごとの基準量。基準量を持つ前からある外部接続（MCP・API）の呼び出しを断らないよう、省略できる。
 * 画面では `requireBaseAmounts` で必須にする
 */
export const baseAmountSchema = z.preprocess(
  emptyToUndefined,
  z.coerce
    .number({ error: "基準量は数値で入力してください" })
    .positive("基準量は0より大きい値で入力してください")
    .optional(),
);

function rateSchema(label: string, max: number) {
  const message = `${label}は0〜${max}の範囲で入力してください`;
  return z.preprocess(
    (value) => emptyToUndefined(value) ?? DEFAULT_APPROXIMATE_RATE,
    z.coerce
      .number({ error: `${label}は数値で入力してください` })
      .min(0, message)
      .max(max, message),
  );
}

/** 記録・プリセットごとの増減率（%）。省略すると `DEFAULT_APPROXIMATE_RATE` */
export const approximateRatesShape = {
  givenAmountRate: rateSchema("与えた量の増減率", MAX_GIVEN_AMOUNT_RATE),
  leftoverRate: rateSchema("残した量の増減率", MAX_LEFTOVER_RATE),
};

/** あいまいモードのすべての商品に基準量があることを確かめる（画面のフォーム用の `superRefine`） */
export function requireBaseAmounts(
  data:
    | { mode: "strict" }
    | { mode: "approximate"; items: { baseAmount?: number }[] },
  ctx: z.RefinementCtx,
): void {
  if (data.mode !== "approximate") {
    return;
  }
  for (const [index, item] of data.items.entries()) {
    if (item.baseAmount == null) {
      ctx.addIssue({
        code: "custom",
        message: "基準量を入力してください",
        path: ["items", index, "baseAmount"],
      });
    }
  }
}
