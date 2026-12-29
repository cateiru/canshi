const RELOADED_AT_KEY = "canshi:navigation:stale-assets-reloaded-at";
/** 読み直しても直らないとき（オフラインなど）に、読み直しを繰り返さないための間隔 */
const RELOAD_INTERVAL_MS = 60_000;

/**
 * 新しい版をデプロイすると、前の版の JavaScript・CSS のファイルはなくなる。前から開いていたページで、まだ読んでいない
 * ファイル（グラフなど）を読もうとして失敗したときは、ページごと読み直して新しい版にする。
 * ページのファイルを読めなかったときは、React Router が読み直す
 */
export function reloadOnStaleAssets() {
  window.addEventListener("vite:preloadError", (event) => {
    if (!canReload()) {
      return;
    }
    event.preventDefault();
    window.location.reload();
  });
}

function canReload() {
  try {
    const reloadedAt = Number(sessionStorage.getItem(RELOADED_AT_KEY));
    if (Date.now() - reloadedAt < RELOAD_INTERVAL_MS) {
      return false;
    }
    sessionStorage.setItem(RELOADED_AT_KEY, String(Date.now()));
    return true;
  } catch {
    // 読み直したことを残せないと、読み直しが止まらなくなるおそれがある
    return false;
  }
}
