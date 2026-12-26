import { and, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { chunkForBoundParameters } from "@/db/batch";
import { getDb } from "@/db/client";
import { type MediaAsset, mediaAssets } from "@/db/schema";
import type { MediaAssetRepository } from "../domain/mediaAssetRepository";
import { PENDING_MEDIA_RECORD_TYPE } from "../domain/recordTypes";
import { MAX_THUMBNAIL_ATTEMPTS } from "../domain/thumbnailQueue";
import { liveMediaRecordCondition } from "./recordOwner";

/** D1 に保存する `MediaAssetRepository`。`d1` を省略すると Next.js のリクエストの D1 を使う */
export function createMediaAssetRepository(
  d1?: D1Database,
): MediaAssetRepository {
  return {
    async listPendingForUser(ids, userId) {
      const db = getDb(d1);
      const rows: MediaAsset[] = [];
      // recordType と uploadedByUserId の分を 2 個予約する
      for (const chunk of chunkForBoundParameters(ids, 2)) {
        rows.push(
          ...(await db
            .select()
            .from(mediaAssets)
            .where(
              and(
                eq(mediaAssets.recordType, PENDING_MEDIA_RECORD_TYPE),
                eq(mediaAssets.uploadedByUserId, userId),
                inArray(mediaAssets.id, chunk),
              ),
            )),
        );
      }
      return rows;
    },

    async assign(recordType, recordId, catId, items, userId) {
      const db = getDb(d1);
      const assignedIds: string[] = [];
      for (const item of items) {
        const updated = await db
          .update(mediaAssets)
          .set(
            item.isPending
              ? {
                  recordType,
                  recordId,
                  catId,
                  sortOrder: item.sortOrder,
                }
              : { sortOrder: item.sortOrder },
          )
          .where(
            and(
              eq(mediaAssets.id, item.id),
              // 同時に別の記録へ紐付けられていないことを条件にする
              eq(
                mediaAssets.recordType,
                item.isPending ? PENDING_MEDIA_RECORD_TYPE : recordType,
              ),
              item.isPending
                ? eq(mediaAssets.uploadedByUserId, userId)
                : undefined,
              // 確認の後に記録が論理削除された場合に、削除済みの記録へ添付しないよう、
              // 文の中でも記録が削除されずにあることを確かめる
              liveMediaRecordCondition(recordType, recordId),
            ),
          )
          .returning({ id: mediaAssets.id });
        assignedIds.push(...updated.map((row) => row.id));
      }
      return assignedIds;
    },

    async completeThumbnail(id, { objectKey, sizeBytes }) {
      const updated = await getDb(d1)
        .update(mediaAssets)
        .set({
          thumbnailObjectKey: objectKey,
          thumbnailSizeBytes: sizeBytes,
          thumbnailAttempts: null,
        })
        .where(eq(mediaAssets.id, id))
        .returning({ id: mediaAssets.id });
      return updated.length > 0;
    },

    async failThumbnail(id, { giveUp }) {
      await getDb(d1)
        .update(mediaAssets)
        .set({
          thumbnailAttempts: giveUp
            ? MAX_THUMBNAIL_ATTEMPTS
            : sql`${mediaAssets.thumbnailAttempts} + 1`,
        })
        // 同時に作っていたほかの処理が、先に作り終えていたら変えない
        .where(
          and(eq(mediaAssets.id, id), isNotNull(mediaAssets.thumbnailAttempts)),
        );
    },
  };
}
