import { useSyncExternalStore } from "react";
import {
  type Appearance,
  parseAccent,
  parseContrast,
  parseFontSize,
  parseTheme,
} from "@/domain/appearance/preferences";

const DATA_KEYS = ["theme", "accent", "contrast", "fontSize"] as const;

/** `<html>` の `data-*` が変わったら知らせる（`saveAppearance` で変えたとき） */
function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true });
  return () => observer.disconnect();
}

/** 変わったかどうかを比べられるよう、文字列で返す */
const getSnapshot = () =>
  DATA_KEYS.map((key) => document.documentElement.dataset[key]).join(" ");

/**
 * この端末で今使っている見た目の設定。最初の描画の前に `<head>` のスクリプト（`applyAppearanceScript`）が
 * Cookie から入れた `<html>` の `data-*` を読む。HTML を作るとき（誰の設定もわからない）は null
 */
export function useAppearance(): Appearance | null {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, () => null);
  if (snapshot === null) {
    return null;
  }
  const [theme, accent, contrast, fontSize] = snapshot.split(" ");
  return {
    theme: parseTheme(theme),
    accent: parseAccent(accent),
    contrast: parseContrast(contrast),
    fontSize: parseFontSize(fontSize),
  };
}
