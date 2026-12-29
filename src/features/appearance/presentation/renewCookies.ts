import {
  COOKIE_RENEWAL_PATH,
  needsCookieRenewal,
  readSavedAppearance,
} from "@/domain/appearance/cookies";
import type { Appearance } from "@/domain/appearance/preferences";
import { keepTourWrites } from "@/features/tour/presentation/tourState";
import { appearanceChangeCount, saveAppearance } from "./saveAppearance";

const KEYS = ["theme", "accent", "contrast", "fontSize"] as const;

function readCookie(name: string): string | undefined {
  return document.cookie
    .split("; ")
    .find((cookie) => cookie.startsWith(`${name}=`))
    ?.slice(name.length + 1);
}

/** 進行中の付け直し */
let renewal: Promise<boolean> | null = null;

/**
 * 見た目の設定とガイドの Cookie を、必要なときだけサーバーに付け直してもらう。前の版の、ブラウザから読めない Cookie を
 * 読めるようにするのと、Safari が 7 日で消さないようにするため（`src/domain/appearance/cookies.ts` の印の説明を参照）。
 * 付け直したら true を返す。
 * 進行中のものがあれば、その結果を返す。重ねて頼むと、応答の届く順によって、待つあいだに変えた設定が失われるため
 */
export function renewCookies(): Promise<boolean> {
  renewal ??= requestRenewal().finally(() => {
    renewal = null;
  });
  return renewal;
}

async function requestRenewal(): Promise<boolean> {
  if (!needsCookieRenewal(readCookie)) {
    return false;
  }
  const countsBefore = new Map(
    KEYS.map((key) => [key, appearanceChangeCount(key)]),
  );
  const restoreTourWrites = keepTourWrites();
  const response = await fetch(COOKIE_RENEWAL_PATH, { method: "POST" });
  if (!response.ok) {
    return false;
  }
  restoreTourWrites();
  const { dataset } = document.documentElement;
  const saved = readSavedAppearance(readCookie);
  for (const key of KEYS) {
    if (appearanceChangeCount(key) !== countsBefore.get(key)) {
      // 待つあいだに変えた設定は、頼んだときの値の Cookie で上書きされているため、書き直す
      saveAppearance(key, dataset[key] as Appearance[typeof key]);
    } else if (saved[key] !== undefined) {
      dataset[key] = saved[key];
    }
  }
  return true;
}
