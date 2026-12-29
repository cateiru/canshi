import { changedAppearanceCookies } from "@/domain/appearance/cookies";
import type { Appearance } from "@/domain/appearance/preferences";

const changeCounts: Partial<Record<keyof Appearance, number>> = {};

/** この設定を、ページを開いてから変えた回数。待つあいだに変えたかを、元の値へ戻したときも含めて確かめるのに使う */
export function appearanceChangeCount(key: keyof Appearance): number {
  return changeCounts[key] ?? 0;
}

/** この端末の見た目の設定を 1 つ変える。Cookie に保存し、表示中のページにもすぐに反映する */
export function saveAppearance<Key extends keyof Appearance>(
  key: Key,
  value: Appearance[Key],
): void {
  changeCounts[key] = appearanceChangeCount(key) + 1;
  document.documentElement.dataset[key] = value;
  for (const cookie of changedAppearanceCookies(key, value)) {
    // biome-ignore lint/suspicious/noDocumentCookie: Cookie Store API は、対応していないブラウザがある
    document.cookie = cookie;
  }
}
