"use client";

import { useCallback } from "react";
import { useGraphqlMutation } from "@/features/graphql/presentation/client/useGraphqlMutation";
import { DiscardPendingMediaDocument } from "./mediaAsset.generated";

/**
 * 記録に付ける前に取り消した下書きを消す関数を返す。
 * 消せなくても期限が切れると消えるため、失敗は知らせず、終わるのも待たない
 */
export function useDiscardPendingMedia(): (assetId: string) => void {
  const discard = useGraphqlMutation(DiscardPendingMediaDocument);
  return useCallback(
    (assetId) => {
      discard({ id: assetId }).catch(() => {});
    },
    [discard],
  );
}
