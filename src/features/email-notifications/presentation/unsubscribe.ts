import { setEmailNotificationEnabled } from "@/application/email-notifications/mutations";
import {
  getUnsubscribeSecret,
  verifyUnsubscribeToken,
} from "@/infrastructure/email-notifications/unsubscribeToken";

/*
 * メールの配信停止の URL（`/unsubscribe/<トークン>`、#916）。メールから開くため、ログインのセッションではなく
 * URL のトークンで認証する。
 *
 * レート制限はしない。署名を確かめるまで D1 を読み書きせず、One-Click はメールのサービスが多くの人の分を
 * 同じ IP アドレスから送るため、IP アドレスで数えると止められない人が出る
 */

type UnsubscribeEnv = Pick<Env, "DB" | "EMAIL_UNSUBSCRIBE_SECRET">;

/** トークンのユーザーの ID を返す。使えないトークンなら null */
export async function readUnsubscribeToken(
  token: string,
  env: UnsubscribeEnv,
): Promise<string | null> {
  const secret = getUnsubscribeSecret(env);
  return secret ? verifyUnsubscribeToken(token, secret) : null;
}

/** トークンのユーザーにメールを送らないようにする。すでに止まっていても成功にし、使えないトークンなら false を返す */
export async function unsubscribeByToken(
  token: string,
  env: UnsubscribeEnv,
): Promise<boolean> {
  const userId = await readUnsubscribeToken(token, env);
  if (userId === null) {
    return false;
  }
  await setEmailNotificationEnabled(userId, false, env.DB);
  return true;
}
