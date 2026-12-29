import type { VapidKeys } from "@block65/webcrypto-web-push";

export type VapidEnv = {
  VAPID_SUBJECT?: string;
  NEXT_PUBLIC_VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
};

/**
 * VAPID 鍵を環境変数（`env`）から読む。
 *
 * いずれかが未設定の場合は null を返す（鍵未生成の環境では Push 送信をスキップする）
 */
export function getVapidKeys(env: VapidEnv): VapidKeys | null {
  const subject = env.VAPID_SUBJECT;
  const publicKey = env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = env.VAPID_PRIVATE_KEY;

  if (!subject || !publicKey || !privateKey) {
    return null;
  }

  return { subject, publicKey, privateKey };
}
