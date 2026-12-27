"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { useGraphqlMutation } from "@/features/graphql/presentation/client/useGraphqlMutation";
import { MarkNotificationsReadDocument } from "./notifications.generated";

type MarkNotificationsReadProps = {
  ids: string[];
};

/**
 * 通知センターに表示した後で、表示中の未読の通知をまとめて既読にする。
 * 完了後は `router.refresh()` で、サーバーで作るヘッダーの `NotificationBadge` を更新する
 */
export function MarkNotificationsRead({ ids }: MarkNotificationsReadProps) {
  const router = useRouter();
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

    markRead({ ids }).then(
      () => router.refresh(),
      // 既読にできなくても一覧は使えるため、知らせない。次に開いたときに、もう一度試す
      () => {},
    );
  }, [ids, markRead, router]);

  return null;
}
