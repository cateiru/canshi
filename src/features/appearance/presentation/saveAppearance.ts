import { changedAppearanceCookies } from "../domain/cookies";
import type { Appearance } from "../domain/preferences";

/** この端末の見た目の設定を 1 つ変える。Cookie に保存し、表示中のページにもすぐに反映する */
export function saveAppearance<Key extends keyof Appearance>(
  key: Key,
  value: Appearance[Key],
): void {
  document.documentElement.dataset[key] = value;
  for (const cookie of changedAppearanceCookies(key, value)) {
    // biome-ignore lint/suspicious/noDocumentCookie: Cookie Store API は、対応していないブラウザがある
    document.cookie = cookie;
  }
}
