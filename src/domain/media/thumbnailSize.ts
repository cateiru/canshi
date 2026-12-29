/**
 * 動画からブラウザで切り出した 1 場面の長辺の上限（px）。サムネイル（長辺 512px）の 2 倍にして、
 * サーバーで縮小したときの画質を保つ
 */
export const VIDEO_FRAME_MAX_EDGE = 1024;

/**
 * 長辺が maxEdge に収まるよう、縦横の比を保った寸法を計算する。
 * 元が maxEdge 以下ならそのままの寸法を返す
 */
export function fitWithinEdge(
  width: number,
  height: number,
  maxEdge: number,
): { width: number; height: number } {
  const longest = Math.max(width, height);
  if (longest <= maxEdge) {
    return { width, height };
  }
  const scale = maxEdge / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}
