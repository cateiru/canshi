<img src="https://raw.githubusercontent.com/cateiru/canshi/refs/heads/main/src/app/opengraph-image.png" style="width: 100%; height: auto;" />

<h1 align="center">CANSHI</h1>

愛猫の日々の行動・健康状態・食事・通院などを記録する Web サービスです。PWA 対応で、スマートフォンからも快適に利用できます。

Cloudflare を利用して簡単にデプロイが可能です。

ChatGPT などの外部 AI エージェントからデータを参照できる MCP サーバーを
`/mcp` で公開しています（[`src/presentation/mcp`](src/presentation/mcp)）。自分で作ったプログラムなどから
トークンで使える API（GraphQL）も `/api/v2` で公開しています（[`src/presentation/api`](src/presentation/api)）。

ユーザー・家などを確認できる運用者向けの管理画面を
[`packages/admin`](packages/admin) に同梱しています。メインアプリと管理画面などで共通の実装
（デザイントークン・UI コンポーネント）は [`packages/shared`](packages/shared) にまとめています。
Worker のログを Mackerel に送る Tail Worker は [`packages/log-forwarder`](packages/log-forwarder) にあります。
CANSHI の紹介ページ（LP）は [`packages/lp`](packages/lp) にあり、Astro で書き出した静的なページを別の Worker で配信します。
お知らせのメールの HTML のテンプレートは [`packages/email`](packages/email) に React Email で書いています。
写真のサムネイルなどを作る Go のコンテナは [`packages/image`](packages/image) にあります。
iOS アプリは [`packages/ios`](packages/ios) にあります。
Worker のデプロイの外で作った Cloudflare の構成（D1・R2・Access）は [`infra`](infra) の OpenTofu で管理しています。

## LICENSE

[MIT](./LICENSE)
