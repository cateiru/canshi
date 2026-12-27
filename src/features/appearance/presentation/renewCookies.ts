import {
  COOKIE_RENEWAL_PATH,
  needsCookieRenewal,
  readSavedAppearance,
} from "../domain/cookies";
import type { Appearance } from "../domain/preferences";
import { saveAppearance } from "./saveAppearance";

function readCookie(name: string): string | undefined {
  return document.cookie
    .split("; ")
    .find((cookie) => cookie.startsWith(`${name}=`))
    ?.slice(name.length + 1);
}

/**
 * 見た目の設定とガイドの Cookie を、必要なときだけサーバーに付け直してもらう。前の版の、ブラウザから読めない Cookie を
 * 読めるようにするのと、Safari が 7 日で消さないようにするため（`../domain/cookies.ts` の印の説明を参照）。
 * 付け直したら true を返す
 */
export async function renewCookies(): Promise<boolean> {
  if (!needsCookieRenewal(readCookie)) {
    return false;
  }
  const { dataset } = document.documentElement;
  const before = { ...dataset };
  const response = await fetch(COOKIE_RENEWAL_PATH, { method: "POST" });
  if (!response.ok) {
    return false;
  }
  for (const [name, value] of Object.entries(readSavedAppearance(readCookie))) {
    const key = name as keyof Appearance;
    const current = dataset[key] as Appearance[typeof key];
    if (current !== before[key]) {
      // 待つあいだに変えた設定は、頼んだときの値の Cookie で上書きされているため、書き直す
      saveAppearance(key, current);
    } else {
      dataset[key] = value;
    }
  }
  return true;
}
