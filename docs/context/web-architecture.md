# 層の分け方・GraphQL・画面を静的にする計画

決まりは [`AGENTS.md`](../../AGENTS.md) の「レイヤー構成」「GraphQL」にある。ここには、その背景と、これからの方針を書く。

## 層の分け方

- issue（#450）は本文がなく、「画面と MCP から DB を直接扱わない」「機能ごとに DDD の層に分ける」は実装の側で解釈した（**要確認**、#456・#459）。
  今はこの形にそろい、Biome で強制しているため、新しいコードも合わせる
- エンティティ・値オブジェクトを class にしないのは、画面と GraphQL の間で、そのまま受け渡しできる値にするため（はじめは、Next.js の Server Component から Client Component へ渡すため）

## GraphQL（#933）

- **決定** Web の画面とスマホアプリが同じ GraphQL を使う。enum の値は大文字にする。一覧はカーソルでページに分け、応答は
  `totalCount`・`edges { cursor node }`・`pageInfo` の形にする
- **決定** GraphQL で作る画面に、スケルトンは出さない。ちらつきが煩わしいため（#1006）
- **決定** 画面の通信とキャッシュは urql と Graphcache を使う。TanStack Query や Relay との併用は採らない（#1010）
- **決定** 画面のデータはブラウザから読む。サーバーで先に読んで HTML に入れる案は採らない。HTML を利用者によらない形にして、
  キャッシュできるようにするため
- **要確認** 1 分あたりの回数とクエリの上限の値・編集で省略した項目を変えない決まり（#998〜#1002）
- 段階 2 の設計の判断は [graphql-stage-2.md](graphql-stage-2.md) にある。段階 3・5 を始める前に読む

## 画面を静的にする（#1035〜#1037）

- **決定** 画面は React Router の SPA にし、Next.js はやめた（#1037）。Astro は LP だけで使う。TanStack Start・TanStack Router とも
  比べたうえで決めたため、蒸し返さない。TanStack Start では React の `<ViewTransition>` が動かなかった
- 見た目の設定の Cookie は、静的な HTML でも読めるよう付け直している（#1035）。しくみは [ui.md](ui.md) の「見た目の設定」にある
- **決定** メインアプリの Worker は `canshi` の 1 つのままにし、画面と API に分けない（#933 の段階 6、#992〜#997）。分ける利点は、画面と別に
  デプロイできることと、API の起動が Next.js の大きさに左右されないことだったが、Next.js をやめて後者がなくなったため
- ログインしているかは `Query.viewer` で読む。JavaScript から読める Cookie は足さない
