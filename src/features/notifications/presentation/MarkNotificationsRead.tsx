"use client";

import { useEffect, useRef } from "react";
import { useGraphqlMutation } from "@/features/graphql/presentation/client/useGraphqlMutation";
import { MarkNotificationsReadDocument } from "./notifications.generated";

type MarkNotificationsReadProps = {
  ids: string[];
};

/**
 * 通知センターに表示した後で、表示中の未読の通知をまとめて既読にする。ヘッダーの未読の件数は、
 * 書き込みの後に自動で読み直される（`cache.ts`）
 */
export function MarkNotificationsRead({ ids }: MarkNotificationsReadProps) {
  const markRead = useGraphqlMutation(MarkNotificationsReadDocument);
  const calledKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (ids.length === 0) {
      return;
    }
    const key = ids.join(",");
    if (calledKeyRef.current === key) {
      return;
    }
    calledKeyRef.current = key;

    // 既読にできなくても一覧は使えるため、知らせない。次に開いたときに、もう一度試す
    markRead({ ids }).catch(() => {});
  }, [ids, markRead]);

  return null;
}
