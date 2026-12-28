import type { FeedingMode } from "@/db/schema";
import { fromGraphqlEnum } from "@/features/graphql/presentation/enumValues";
import { formatFeedingItemAmounts } from "../domain/labels";
import type { FeedingItemAmountsFragment } from "./feedingRecords.generated";

/** GraphQL で読んだ明細の、与えた量・残した量を表示する文字にする */
export function formatFeedingItemAmountsOf(
  mode: FeedingMode,
  item: FeedingItemAmountsFragment,
) {
  return formatFeedingItemAmounts(mode, {
    amountUnit: fromGraphqlEnum(item.amountUnit),
    givenAmountG: item.givenAmountG,
    leftoverAmountG: item.leftoverAmountG,
    givenAmountLevel:
      item.givenAmountLevel && fromGraphqlEnum(item.givenAmountLevel),
    leftoverLevel: item.leftoverLevel && fromGraphqlEnum(item.leftoverLevel),
  });
}
