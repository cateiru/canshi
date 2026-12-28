import { z } from "zod";
import {
  DEFAULT_APPROXIMATE_RATE,
  MAX_GIVEN_AMOUNT_RATE,
  MAX_LEFTOVER_RATE,
} from "@/features/feeding-records/domain/approximateAmounts";

/*
 * ごはんの記録とプリセットの操作で共通の、あいまいモードの基準量・増減率の引数。
 * 基準量を持つ前からある呼び出しを断らないよう、どれも省略できる
 */

export const BASE_AMOUNT_DESCRIPTION =
  "基準量。与えた量の「普通」にあたる量（商品の amountUnit の単位。g か ml、あいまいモード）";

export const APPROXIMATE_ESTIMATE_DESCRIPTION =
  "あいまいモードで各商品に baseAmount（「普通」にあたる基準量）も指定すると、" +
  "givenAmountRate・leftoverRate（増減率）を使って推定摂取量・推定カロリーを計算する。" +
  "baseAmount を省略した商品は推定値を計算しない。";

export const approximateRateFields = {
  givenAmountRate: z
    .number()
    .optional()
    .describe(
      "与えた量の増減率（%、あいまいモード）。less は基準量からこの割合だけ少なく、more は多く計算する。" +
        `0〜${MAX_GIVEN_AMOUNT_RATE}。追加で省略すると ${DEFAULT_APPROXIMATE_RATE}`,
    ),
  leftoverRate: z
    .number()
    .optional()
    .describe(
      "残した量の増減率（%、あいまいモード）。little は与えた量のこの割合を残し、most はこの割合だけ食べたとして計算する。" +
        `0〜${MAX_LEFTOVER_RATE}。追加で省略すると ${DEFAULT_APPROXIMATE_RATE}`,
    ),
};
