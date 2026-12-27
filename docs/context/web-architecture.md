# 層の分け方・GraphQL・画面を静的にする計画

決まりは [`AGENTS.md`](../../AGENTS.md) の「レイヤー構成」「GraphQL」にある。ここには、その背景と、これからの方針を書く。

## 層の分け方

- issue（#450）は本文がなく、「画面と MCP から DB を直接扱わない」「機能ごとに DDD の層に分ける」は実装の側で解釈した（**要確認**、#456・#459）。
  今はこの形にそろい、Biome で強制しているため、新しいコードも合わせる
- エンティティ・値オブジェクトを class にしないのは、Server Component から Client Component へ渡せるようにするため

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

- **決定** 画面を GraphQL に切り替えた後、React Router の SPA にして Next.js をやめる。Astro は LP だけで使う。TanStack Start・TanStack Router とも
  比べたうえで決めたため、蒸し返さない。TanStack Start では React の `<ViewTransition>` が動かなかった
- 見た目の設定の Cookie は、静的な HTML でも読めるよう付け直している（#1035）。しくみは [ui.md](ui.md) の「見た目の設定」にある
- 切り替えは段階 5 の最後に一度で行う。段階 6（#992〜#997）は保留で、#1037 が終わってから行うかを決める
- それまでに作る画面では、新しく使う Next.js の機能を `Link`・`useRouter`・`notFound` などにとどめる
- ログインしているかは `Query.viewer` で読む。JavaScript から読める Cookie は足さない
