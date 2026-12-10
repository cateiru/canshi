/** ログイン後の遷移先の既定値 */
export const DEFAULT_CALLBACK_URL = "/";

/** 相対パスを解釈するための仮のオリジン。結果がこのオリジンのままかで外部への遷移を判定する */
const BASE_ORIGIN = "http://canshi.invalid";

/**
 * `/login?callbackUrl=...` の値を、ログイン後に遷移してよいアプリ内のパスに限定する。
 * 外部サイトへのオープンリダイレクトを防ぐため、`/` で始まる相対パス以外
 * （`https://...`・`//example.com`・`/\example.com` など）は既定値にする。
 *
 * ブラウザ（と Next.js のリダイレクト）は URL を解釈するときにタブ・改行を取り除くため、
 * `/\t/example.com` は `//example.com` として外部へ遷移してしまう。制御文字を拒否したうえで、
 * URL として解釈し直した結果が同じオリジンのパスであることを確かめ、解釈後のパスを返す。
 *
 * 解釈するとドットセグメント（`.`・`..`、そのパーセントエンコード）が取り除かれるため、
 * `/.//evil.example` や `/a/..//evil.example` は `//evil.example` になる。入力の先頭だけでなく、
 * 解釈後のパスが `//` で始まらないことも確かめる
 */
export function sanitizeCallbackUrl(value: unknown): string {
  if (typeof value !== "string") {
    return DEFAULT_CALLBACK_URL;
  }
  if (
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\") ||
    // biome-ignore lint/suspicious/noControlCharactersInRegex: 制御文字を拒否するため
    /[\u0000-\u001F\u007F]/.test(value)
  ) {
    return DEFAULT_CALLBACK_URL;
  }

  let url: URL;
  try {
    url = new URL(value, BASE_ORIGIN);
  } catch {
    return DEFAULT_CALLBACK_URL;
  }
  if (
    url.origin !== BASE_ORIGIN ||
    url.pathname.startsWith("//") ||
    url.pathname === "/login"
  ) {
    return DEFAULT_CALLBACK_URL;
  }
  return `${url.pathname}${url.search}${url.hash}`;
}

/**
 * ログイン後の遷移先を `callbackUrl` に付けた URL を返す。ログイン画面と、ログイン前に開ける
 * 見た目設定を行き来しても遷移先を失わないようにする。既定値のときは付けない。
 * `callbackUrl` は `sanitizeCallbackUrl` で確かめた値を渡すこと
 */
export function withCallbackUrl(path: string, callbackUrl: string): string {
  if (callbackUrl === DEFAULT_CALLBACK_URL) {
    return path;
  }
  return `${path}?${new URLSearchParams({ callbackUrl })}`;
}
