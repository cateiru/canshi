import { MediaUploadError } from "@/features/media/infrastructure/storage";
import {
  mediaUploadCost,
  RATE_LIMITED_MESSAGE,
} from "@/features/rate-limits/domain/rateLimitPolicy";
import { isRateLimited } from "@/features/rate-limits/infrastructure/rateLimiter";
import type { OperationContext } from "./context";

/**
 * AI・API から画像を保存する前に、画面からのアップロードと同じ数（ユーザーごと、大きさで重みを付ける）に
 * 入れる（`src/features/rate-limits`）。超えていたら、ほかの画像の失敗と同じく `MediaUploadError` を投げ、
 * 呼び出し元が結果のメッセージにする
 */
export async function assertImageUploadAllowed(
  ctx: OperationContext,
  userId: string,
  image: Uint8Array,
): Promise<void> {
  if (
    await isRateLimited(
      "media-upload",
      { userId },
      { cost: mediaUploadCost(image.byteLength), env: ctx.env },
    )
  ) {
    throw new MediaUploadError(RATE_LIMITED_MESSAGE, 429);
  }
}
