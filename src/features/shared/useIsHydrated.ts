import { useSyncExternalStore } from "react";

const subscribeNothing = () => () => {};

/**
 * ブラウザで動き出しているか。先に描いておいた HTML と、動き出したときの最初の描画では false になる。
 * URL・ログインの状態のように HTML を作るときにはわからないもので、表示を変えるときに使う
 */
export function useIsHydrated(): boolean {
  return useSyncExternalStore(
    subscribeNothing,
    () => true,
    () => false,
  );
}
