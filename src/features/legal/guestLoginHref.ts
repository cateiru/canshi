import {
  sanitizeCallbackUrl,
  withCallbackUrl,
} from "@/features/auth/domain/callbackUrl";
import { getCurrentUser } from "@/features/auth/presentation/session";

/**
 * 規約・ポリシーのページを未ログインで開いたときに、パンくずで戻るログイン画面の URL。
 * ログイン画面から開いたときのログイン後の遷移先（`callbackUrl`）を引き継ぐ。ログイン中は undefined
 */
export async function guestLoginHref(
  callbackUrl: unknown,
): Promise<string | undefined> {
  if (await getCurrentUser()) {
    return undefined;
  }
  return withCallbackUrl("/login", sanitizeCallbackUrl(callbackUrl));
}
