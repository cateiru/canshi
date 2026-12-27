import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";
import type { NextConfig } from "next";

const isDevelopment = process.env.NODE_ENV === "development";

/** `src/server/app.ts` が応答するパス。本番では `src/worker.ts` が、画面（Next.js）に渡す前に処理する */
const SERVER_PATHS = [
  "/api/:path*",
  "/media/:path*",
  "/calendar/:path*",
  "/login/:path(start|app|callback|development)",
  "/invitations/:token/inviter-icon",
  "/unsubscribe/:token/one-click",
];

const nextConfig: NextConfig = {
  agentRules: false,
  // next dev の DevTools インジケーター（画面左下の丸いバッジ）を無効化する。
  // VRT (e2e/app/vrt.spec.ts) は `next dev` に対して実行しており、このバッジは
  // クリック状態などにより表示が揺れるため、e2e/vrt-snapshot.ts の
  // ALWAYS_MASKED_SELECTORS でマスクしようとしていたが、DevTools インジケーターの
  // ホスト要素は `display: contents` でレイアウト上のサイズを持たず、Playwright の
  // screenshot({ mask }) はマスク対象要素の bounding box を矩形で塗りつぶす仕組みのため
  // 効かず、実際には差分として検出されてしまっていた
  devIndicators: false,
  // 以前のホーム（/home）はなくし、ねこ一覧をトップにした。ブックマークなどの古い URL から来ても開けるようにする
  async redirects() {
    return [{ source: "/home", destination: "/cats", permanent: false }];
  },
  // `next dev` は `src/worker.ts` を通らないため、開発のときだけ読む `src/app/dev/server/route.dev.ts` に送る
  pageExtensions: ["tsx", "ts", ...(isDevelopment ? ["dev.ts"] : [])],
  async rewrites() {
    return {
      beforeFiles: isDevelopment
        ? SERVER_PATHS.map((source) => ({ source, destination: "/dev/server" }))
        : [],
      afterFiles: [],
      fallback: [],
    };
  },
};

export default nextConfig;

// next build（本番ビルド）では実行せず、next dev 時のみ Cloudflare bindings を初期化する
if (isDevelopment) {
  initOpenNextCloudflareForDev();
}
