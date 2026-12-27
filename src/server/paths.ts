/**
 * 画面を置かず、サーバー（`./app.ts`）だけが応答するパス（そのパスと、その下のパス）。当てはまる処理がなければ、
 * 画面には渡さずに 404 にする
 */
const SERVER_ONLY_PATHS = ["/api", "/media", "/calendar"];

/** 画面ではなく、サーバーだけが応答するパスかどうか */
export function isServerOnlyPath(pathname: string): boolean {
  return SERVER_ONLY_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  );
}
