"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { addToast, Button } from "@/components/ui";
import type { EmailNotificationActionResult } from "./actions";

type Props = {
  action: () => Promise<EmailNotificationActionResult>;
};

/** メールの配信停止のページで、メールを止めるボタン。止めたらページを読み直し、止まったことを表示する */
export function UnsubscribeButton({ action }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function handlePress() {
    startTransition(async () => {
      try {
        const result = await action();
        if (result.error) {
          addToast({ title: result.error, color: "error" });
          return;
        }
        addToast({ title: "メールでの通知を止めました", color: "success" });
        router.refresh();
      } catch {
        addToast({ title: "メールを止められませんでした", color: "error" });
      }
    });
  }

  return (
    <Button variant="primary" isDisabled={isPending} onPress={handlePress}>
      {isPending ? "止めています..." : "メールでの通知を止める"}
    </Button>
  );
}
