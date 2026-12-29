# AGENTS.md

このファイルは Claude（および他の AI コーディングエージェント）がこのリポジトリで作業する際のガイドとして参照する。
`CLAUDE.md` はこのファイルへのシンボリックリンク。

## 作業の文脈（必須）

**作業を始める前に [`docs/context/README.md`](docs/context/README.md) を開き、
[`docs/context/working-agreements.md`](docs/context/working-agreements.md) と、索引から触る場所に当てはまるファイルを読むこと。**
コードを読むだけではわからない、決めたこととその理由・ハマりどころ・残っている作業を置いている。

- 「**決定**」と書いてあることは、メンテナーが決めたこと。変えたいときは先に確認する
- 作業で決めたこと・わかったことは、エージェントごとのメモリではなく `docs/context` に、その作業の PR の中で書く。
  古くなった記述も同じ PR で直す
- リポジトリは公開されているため、公開してよいことだけを書く（書き方と書かないものは `docs/context/README.md` の
  「書くときの決まり」）

## リリースノートの記載（必須）

ユーザーから見て意味のある変更（機能追加・仕様変更・不具合修正など）を行った場合は、
コミットに含める形で `src/presentation/release-notes/release-notes.json` に変更点を追記すること。
表示専用ページ（`/release-notes`）や内部リファクタリング・テストのみの変更など、
ユーザーに影響しない差分では追記不要。

追記の手順:

1. `src/presentation/release-notes/schema.ts` の `releaseNoteSchema` に従い、配列の先頭ではなく
   末尾に新しいエントリを追加する（表示順は `src/presentation/release-notes/data.ts` が日付で
   自動的に並べ替えるため、記載位置は問わない）。
2. 各フィールド:
   - `version`: `package.json` の `version` を、このエントリと同じ値に更新すること
     （`package.json` の `version` とこのエントリの `version` を必ず一致させる。
     どれだけ上げるかは後述の「バージョンアップ」を参照）。
   - `date`: 変更をコミットする日付（`YYYY-MM-DD`）。
   - `title`: 変更内容を要約する短い見出し。
   - `items`: ユーザー向けの変更点を日本語の箇条書きで1件以上。実装の詳細ではなく、
     ユーザーが体感できる変化を書く。
3. `pnpm test` で `src/presentation/release-notes/data.test.ts` が通ることを確認する
   （JSON がスキーマ違反だとここで失敗する）。

リリースノートは `/release-notes` ページ（設定ページ「更新情報」からも遷移可能）で
一覧表示される。

**1 PR = 1 リリースノートエントリ。** 同じ PR の中で追記や修正が発生し複数エントリに
分かれてしまった場合も、最終的にはその PR の変更点として 1 件のエントリにまとめること
（`items` は複数行の箇条書きにしてよい）。

## ヘルプの更新

画面の操作や記録の項目を変えたときは、ヘルプ（`/help/*`）の説明とスクリーンショットも合わせて
更新すること。構成とスクリーンショットの撮り直し方は [`src/presentation/help/README.md`](src/presentation/help/README.md) を参照。

## 利用規約・プライバシーポリシーの変更

利用規約（`/terms`）とプライバシーポリシー（`/privacy`）の文面は `src/presentation/legal/terms.tsx`・`privacy.tsx` にある。
変更は、変更後の内容と効力が生じる日をその日より前にお知らせする決まりなので、ユーザーの指示なしに文面を変えない。
保存する情報や使う外部のサービス（アクセス解析など）を変えたときは、プライバシーポリシーと食い違わないかを確かめ、
食い違うならユーザーに伝える。詳細は [`src/presentation/legal/README.md`](src/presentation/legal/README.md) を参照。

## バージョンアップ（必須）

上記のリリースノートを追記する際、`version` をどれだけ上げるか（パッチ／マイナー／
メジャー）を判断し、`package.json` の `version` と一致させる必要がある。判断基準と
具体的な更新手順は `.codex/skills/version-bump/SKILL.md`
（Claude からは `.claude/skills/version-bump/SKILL.md` としても参照可能。実体は同じ
ファイルへのシンボリックリンク）を参照すること。

**1 PR = 1 回のバージョンアップ。** リリースノートエントリと同様、1 PR につき
バージョンの上げ幅は 1 回分（パッチ 1 つ、またはマイナー 1 つ）とする。

## skill の作成・改修

このリポジトリの skill（`version-bump` など）は `.codex/skills/<skill-name>/SKILL.md`
に実体を置き、`.claude/skills/<skill-name>` はそこへのディレクトリシンボリック
リンクとする。新しい skill を作る、または既存の skill を直すときは
`.codex/skills/skill-creation/SKILL.md`（Claude からは
`.claude/skills/skill-creation/SKILL.md` としても参照可能。実体は同じ
ディレクトリへのシンボリックリンク）に従うこと。

## デプロイ

メインアプリは、Cloudflare 側の GitHub App（Workers Builds）で自動的にデプロイされる。
`main` にマージされるとデプロイがトリガーされるため、手動で `wrangler deploy` する必要はない。
管理画面（`packages/admin`）も同じく Workers Builds で、管理画面に関わるファイルが変わったときだけ
自動でデプロイされる（`main` 以外のブランチではプレビューが作られる）。紹介ページ（LP、`packages/lp`）も同じ。
画像処理（`packages/image`）も、関わるファイルが `main` で変わると自動でデプロイされる（プレビューは作られない）。

本番 D1 のマイグレーションは自動では適用されず、`pnpm db:migrate:remote` を手動で実行したときだけ
適用される。マイグレーションを含む PR は、マージと同時に新しいコードがデプロイされることを前提に、
適用のタイミング（マージ前に適用してよいか）を PR 本文に書くこと。
詳細は [`docs/deploy.md`](docs/deploy.md) の「デプロイ手順」を参照。

Worker のデプロイの外で作った Cloudflare の構成（D1・R2・Access のアプリケーションとポリシー）は `infra/` の
OpenTofu で管理する（Terraform の CLI は使わない）。これらを変えるときはダッシュボードや Cloudflare CLI ではなく
`infra/` を変え、apply はユーザーが手元で行う。プロバイダのバージョンは、2026-12 の HashiCorp の
GitHub リポジトリへのサプライチェーン攻撃を受けて固定しているため、勝手に上げない・`.terraform.lock.hcl` を
作り直さない（[`infra/README.md`](infra/README.md)）。

## コードレビュー

PR のレビューコメント（インラインコメント・レビュー本文・サマリーを含む）は、
コードやエラーメッセージの引用を除き、必ず日本語で書くこと。

## レイヤー構成

DDD のレイヤードアーキテクチャにならって 4 つの層に分ける。依存してよいのは外側から内側への向きだけ。
層ごとに `src` の直下のディレクトリへまとめ、その中を機能で分ける（#1137）。

- `src/presentation/<機能>/`：画面のコンポーネント（`*.tsx`・CSS Modules）、GraphQL（`graphql.ts`）、画面以外の応答（`routes.ts`）、
  外部接続（MCP のツール・API）の操作（`src/presentation/external-access/operations/**`）。ログイン・猫や家を参照できるかの確認、
  フォーム・操作の引数の解析、遷移やエラーの文言を受け持つ。`src/app/**`・`src/server/**`・`src/components/**` もこの層として扱う。
  application・infrastructure・domain を使ってよい。
- `src/application/<機能>/`：ユースケース（`mutations.ts` など）。見つからない・無効などの判断をし、domain で中身を作って
  infrastructure のリポジトリで保存する。domain・infrastructure を使ってよい。
- `src/infrastructure/<機能>/`：D1・R2 を読み書きする実装。リポジトリ（`<entity>Repository.ts`）と、画面・MCP 向けの
  読み取り（`queries.ts`・`*Queries.ts`）を置く。domain だけを使ってよい。
- `src/domain/`：DB に触れない業務の規則。ほかの層・DB・React に依存しない。
  - `src/domain/entity/`：エンティティ。機能で分けずに、すべてここに置く
  - `src/domain/<機能>/`：値オブジェクト・リポジトリの interface・入力の規則（`schema.ts`）・純粋な計算
    （`calculations.ts`）・表示名（`labels.ts`）など、エンティティのほかのもの

業務の規則を持たないものは、次のように置く。

- 画面だけのもの（`navigation`・`pwa`・`release-notes`・`help`・`legal`、共通の部品・hook の `shared`）は `src/presentation/` に置く
- どの層からも使う関数（日時・ログ・入力の変換など）は `src/shared/` に置く。4 つの層・DB・React・React Router に依存しない
  （型だけなら `@/db/schema` を使ってよい）
- テストと E2E だけで使う関数・データは `src/testing/<機能>/` に置く

`src/db/schema`（テーブル定義・型・定数）は、どの層から import してもよい。

### エンティティ・値オブジェクト・リポジトリ

- エンティティは `src/domain/entity/<entity>.ts` に置く（例：`waterRecord.ts`）。型は
  `@/db/schema` の行の型をそのまま使い、保存する中身の型（`WaterRecordContent`）と、入力から中身を作る
  関数（`toWaterRecordContent`）を定義する。保存時に求める値（推定飲水量など）はこの関数で計算する。
- 値オブジェクトは、ID を持たず値で比べる、規則を持つ値。readonly の型と、作る・計算する関数を
  `src/domain/<機能>/` の同じモジュールに置く（例：`waterAmount.ts`・`catWeight.ts`・`cleaningFrequency.ts`・`medicationPeriod.ts`）。
  画面と GraphQL の間でそのまま受け渡しできるよう、エンティティ・値オブジェクトは class にしない。
  DB の列は平らなままにし、エンティティの関数の中で値オブジェクトを作って列に戻す。
- リポジトリの interface は `src/domain/<機能>/<entity>Repository.ts` に、D1 の実装は
  `src/infrastructure/<機能>/<entity>Repository.ts` に置き、`createXxxRepository(d1)` で作る。
- 複数のテーブルを同時に書き換える処理（従属する行の削除・参照の解除・通知の完了など）は、D1 では batch でしか
  原子的にできないため、リポジトリのメソッドの中で 1 つの batch にする。家のメンバー・オーナーであることなど、
  書き込みの直前に変わりうる条件も、リポジトリの文の中で確かめる（`addForMember`・`renameAsOwner` など）。
- 記録（`src/db/README.md` の 14 テーブル）を書き込むリポジトリのメソッドは、操作した人（`RecordActor`）を受け取り、
  `src/db/recordChangeLog.ts` の `insertRecordChangeLog` を同じ batch に並べて履歴を残す。presentation で GraphQL なら
  `ctx.actor` を、外部接続の操作なら `OperationAccess` の `actor` を渡す。
- 読み取りはリポジトリに入れず、`src/infrastructure/<機能>/queries.ts` に画面・MCP 向けの関数として置く。presentation は
  読み取りでは queries を直接使ってよい。リポジトリに分けた書き込みは、必ず application を通す。

### 守ること

- 層の依存の向きは Biome の `noRestrictedImports`（`biome.json` の `overrides`）で禁止している。
  - presentation から `@/db/client`・`@/db/batch`・`drizzle-orm` を import しない。
  - application から DB・React・React Router と presentation を import しない。
  - infrastructure から React Router と application・presentation を import しない。
  - domain から DB・React・React Router と、ほかの層を import しない。
  - `src/shared` から DB・React・React Router と、すべての層を import しない。
  - 画面と共通の部品から `react-router` を直接 import しない（下の「画面」を参照）。
  - overrides は層ごとに対象が重ならないようにする。
- application・infrastructure の関数は、D1・R2 などのバインディングを必ず引数で受け取る（D1 だけなら最後の引数の
  `d1: D1Database`、R2 なども使うなら `env`）。省略できる引数にすると、渡し忘れに型で気づけないため、
  必須にする。
- 認可（GraphQL の `requireCat`・`requireHousehold`、外部接続の権限の確認）は、presentation で行う。application の関数には確認済みの ID を渡す。
  ただし、確認から書き込みまでの間に家から外された場合に備えて、リポジトリの文の中でも所属を確かめる場合がある
  （`createFoodProduct` など）。
- 次の処理は技術的な処理として infrastructure に置いたまま、リポジトリには分けていない。presentation から直接使ってよい。
  - ログインとセッション（`src/infrastructure/auth/sessions.ts`・`users.ts`・`oidc.ts`）
  - OAuth の KV・MCP の権限と利用状況（`src/infrastructure/mcp/**`）
  - Push の送信（`src/infrastructure/push/sendPush.ts`・`sendTestPush.ts`）
  - R2 への保存・配信（`src/infrastructure/media/storage.ts`・`serve.ts`）と、共通のごはん商品の画像の加工（`image.ts`）
  - プロフィール画像の付け替え（`src/infrastructure/cats/applyProfileImage.ts`・`src/infrastructure/users/applyUserIcon.ts`）

## 画面（`src/app`）

画面は React Router の SPA（フレームワークモード・`ssr: false`）。静的なファイルにビルドし、Worker を通さずに配信する
（[`docs/deploy.md`](docs/deploy.md) の「画面の配信」）。

- URL は `src/app/**/page.tsx` の置き場所で決まる（`src/app/routes.ts`）。`[catId]` は 1 つの値、`[[date]]` は省略できる値。
  `layout.tsx` は、中のページを `<Outlet />` で描く
- 画面を足して `delivery.test.ts` が落ちたら、`public/_redirects` に URL を足す。足さないと、その URL を直接開いたときに 404 になる
- `page.tsx` は `params`（URL の値）を props で受け取る。クエリは `useSearchParamsRecord`、title などは `export const meta = pageMeta(...)`
- 画面を移るもの（`Link`・`useRouter`・`usePathname`・`notFound` など）は、`react-router` ではなく `src/presentation/navigation` の
  `Link`・`router` から import する
- HTML には利用者のデータを入れない。HTML はどの URL でも同じため、URL・Cookie・`localStorage`・今の時刻で変わるものを最初の描画に
  使わず、ブラウザで動き出してから出す（`useIsHydrated`）。最初の描画が HTML と違うと、React がページを作り直す

## 画面以外の応答（`src/server`）

API・GraphQL・写真の配信・ログインなど、画面以外の応答は `src/server/app.ts`（Hono）で返す。
`src/worker.ts` が、送信元ごとの数の確認・OAuth の後に呼ぶ。

- 経路は `src/presentation/<機能>/routes.ts` の `defineXxxRoutes(app)` に書き、`src/server/app.ts` で束ねる
- ログインの要る経路には `requireSession`（`src/presentation/auth/requireSession.ts`）を付け、`c.get("user")` で読む
- D1・R2 は `c.env` から渡し、応答の後の処理は `deferWith(c.executionCtx)`（`src/shared/defer.ts`）で登録する
- 残してよい応答には `Cache-Control` を付ける。付けなければ `private, no-store` になる（`src/server/cacheControl.ts`）
- `/api`・`/media`・`/calendar` の外に経路を足すときは、`src/server/paths.ts` の `SERVER_PATHS` と、`wrangler.toml` の
  `run_worker_first` にも足す。静的なファイルより先に Worker が応答する必要があるため（漏れると `delivery.test.ts` が落ちる）

## 外部接続（AI との接続・API）

入口も、許可のしかたも別のもの。

- AI との接続は、家・ねこ・記録の種類・操作ごとに選んだ範囲（`src/domain/external-access/permissionRules.ts`）で動く。
  MCP のツールは、操作（`src/presentation/external-access/operations/**`）を呼び、操作ごとに範囲を確かめる。
  呼んだものの呼び方（「この接続」）は、メッセージに直接書かず `caller` を使う
- API（`/api/v2`、`src/presentation/api/routes.ts`）は、画面と同じ GraphQL の一部を公開する
  （下の「外部接続に公開する項目」）。トークンは発行したユーザーとして動き、書き込みは「書く」を許可したものだけができる
- できることを足すときは、MCP の操作と GraphQL の両方に要るかを確かめる
- 公開した API の型・項目・引数を、互換性のない形で変えない（CI の `graphql-schema` が確かめる）

## GraphQL（Web の画面・スマホアプリ）

`/api/app/graphql` は、Web の画面とスマホアプリの両方が使う API（Yoga・Pothos）。ログイン中のユーザーとして動き、
外部接続の API（`/api/v2`）とは入口もログインの方法も別のもの。手本はうんちの記録（`src/presentation/poop-records/graphql.ts`）。

機能を足す手順：

1. `src/presentation/<機能>/graphql.ts` に `defineXxxGraphql(builder)` を書き、
   `src/presentation/graphql/schema.ts` の `DEFINITIONS` に足す
2. `pnpm graphql:schema` で `schema.graphql`・`schema.external.graphql` を書き出してコミットする（忘れると `pnpm test` が落ちる）。
   `schema.external.graphql`（外部接続の API に公開するもの）に差分が出たら、下の「外部接続に公開する項目」を確かめる
3. `src/presentation/graphql/client/cache.ts` に、足した型・書き込みを書く（下の「GraphQL で作る画面」を参照。
   画面をまだ作らなくても要る。忘れると `cache.test.ts` が落ちる）
4. `graphql.test.ts` を、`executeGraphql`（`src/testing/graphql/`）で実行して書く。画面から保存したときと同じ値・
   変更の履歴、別の家の猫、メモリーへ移した猫、D1 への往復の数を確かめる。DB は `createTestDb`（`src/db/testing/testDb.ts`）で
   作り、人・家・猫は `insertHouseholds` で入れる。D1 の引数には `TEST_D1` を渡す。
   猫に属する記録なら、どの記録にも当てはまる決まりは `testCatRecordGraphql`（`src/testing/graphql/catRecord.ts`）で
   確かめ、項目ごとの値だけを書く

守ること：

- 型の目印は `graphqlObjectRef` で作り、`builder` をモジュールの直下で使わない（開発サーバーでファイルを変えたときに
  二重に登録されて壊れる）
- 猫の ID を受け取るリゾルバーは、必ず `requireCat`（書き込みは `requireWritableCat`）を、家の ID を受け取るものは
  `requireHousehold` を通す。参照できないものは、存在しないものと区別せず `notFoundError` にする
- 猫に属する記録の一覧・1 件の読み取り・削除は `defineCatRecord`、追加・編集は `defineCatRecordSave`
  （`src/presentation/graphql/catRecord.ts`）で足す。猫の確認・入力の確認・添付の反映は、この中で行う
  薬ごとの投薬実績のように、一覧が猫ではないものに属するときは、`defineRecordConnection` と `defineCatRecordItem` に分けて使う
- 読み取りは queries、書き込みは application の関数を呼ぶ。最後の引数に `ctx.env.DB` を、操作した人に
  `ctx.actor` を渡す
- 入力は `parseGraphqlInput` で、画面のフォームと同じ zod スキーマで確かめる。編集の入力は、省略した項目を変えず、
  null で空にする
- 作成・編集は、保存したものを直接返さず、`defineSavePayload`（`src/presentation/graphql/savePayload.ts`）で作る
  `Save<名前>Payload` で包む。公開した後に、互換性を保ったまま項目を足せるようにするため（飲水の記録だけは、決める前に
  公開したため直接返す）。記録は、項目の名前を `record` にする
- 写真・動画を持つ型には `media: t.field(recordMediaField(builder, "<種別>"))` を足し、作成・編集の入力には `mediaAssetIds` を
  足して `saveInputMedia` で反映する（`src/presentation/media/graphql.ts`）。ファイルの本体は GraphQL で送らず、先に
  `/api/media/uploads` へ送った下書きの ID を渡す。本体は保存できて添付だけ失敗したときは、エラーにせず、結果の
  `mediaError` に理由を入れて返す（`defineSavePayload` の `hasMedia`）
- 一覧はページ番号ではなくカーソルでページに分ける（`connectionArgs`・`toRecordPageRequest`・`defineConnectionType`・
  `connectionComplexity`）。画面の「前のページ」「次のページ」は `GraphqlPagination` を使う
- 家のごはん商品・プリセットや猫の服薬予定のように、日々増えるものではなく、画面で一度にすべて使う一覧は、ページに分けずに
  `Household`・`Cat` の項目として配列で返す
- 同じ記録の一覧をいくつかの型（支出の `Household`・`Cat` など）に足すときは、`defineConnectionType` で作った 1 つの型を
  `defineRecordConnectionField` に渡す。期間でも絞る一覧は `filtersByDate` を付ける
- グラフのように期間に入るものをすべて返す項目は、`dateRangeArgs`・`toDateRange`
  （`src/presentation/graphql/dateRange.ts`）で期間を受け取り、点だけの軽い型を配列で返す
- 猫・記録ごとの項目は `graphqlLoader` でまとめて読み、1 件ずつ D1 と往復しない。猫ごとの記録のページは
  `selectRecordPages`（`src/db/recordPages.ts`）で読む。日時の列が `occurredAt` でない記録や、猫ではなく薬などに属する記録は、
  読む列を最後の引数で指定する
- 1 回のリクエストに並べて使う書き込み（複数の猫にまとめて記録する `createFeedingRecord`）は、結果を `nullable: true` に
  する。null にならない項目が失敗すると、後ろの書き込みが実行されないため
- エラーは `AppGraphqlError` で投げる。ほかの例外は中身を隠して `logError` で残る
- 日付・時刻の項目は `LocalDate`・`LocalTime`、作成・編集の日時のような実際の日時は `DateTime` にする
- enum の値は `graphqlEnumValues` で作る。GraphQL では大文字（`DARK_BROWN`）、リゾルバーと DB では小文字
  （`dark_brown`）になる。説明に値を書くときも大文字にする
- 公開した型・項目・引数を、互換性のない形で変えない。古い版のスマホアプリが使い続けるため、新しい項目を足す。
  CI の `graphql-schema` が PR のベースと比べて落とす。わざと壊すときは、PR に `graphql-breaking-change` の
  ラベルを付けて再実行する

### 外部接続に公開する項目

外部接続の API には、同じ定義・同じリゾルバーのうち、定義に付けたディレクティブで公開すると決めたものだけを公開する
（しくみは `src/presentation/graphql/externalSchema.ts`）。トークンは発行したユーザーとして動く。

- Query・Mutation は、`directives: { api: {} }` を付けた項目だけを公開する。`defineCatRecordSave` で足す追加・編集は、
  `api: true` を渡したときだけ公開する。1 件の読み取り（`defineCatRecordItem`）は公開し、削除は公開しない
- ほかの型は、公開した Query・Mutation からたどれれば、足した項目もそのまま公開される。`schema.external.graphql` に
  差分が出たら、トークンから使えてよいものかを確かめ、公開しない項目には `directives: { internal: {} }` を付ける。
  `Viewer` は型に `internal` を付けてあり、`api` を付けた項目だけを公開する
- 家・猫を参照できるかは、画面と同じリゾルバーが確かめる（`requireCat` など）。別の人の家・猫に使えないことを、公開した
  すべての Query・Mutation について `src/presentation/api/schema.test.ts` で確かめている
- リゾルバーの中で、記録を操作した人には `ctx.actor` を渡す。`userActor(ctx.user)` にすると、トークンの操作が
  画面からの操作として残る

### GraphQL で作る画面

画面のデータはブラウザから GraphQL で読み書きし、サーバーでは読まない（SSR しない）。手本は飲水の記録の 3 画面
（`src/presentation/water-records/` の `WaterRecordsPage.tsx`・`NewWaterRecordPage.tsx`・`EditWaterRecordPage.tsx`）。
共通の部品は `src/presentation/graphql/client/` にある。通信とキャッシュは urql と Graphcache を使うが、
画面からは直接使わず、下の hook を通す。

1. クエリを `src/presentation/<機能>/<名前>.graphql` に書き、`pnpm graphql:codegen` で隣に `<名前>.generated.ts` を
   作ってコミットする（忘れると CI の `ci` ジョブが落ちる）。スキーマも変えたときは、先に `pnpm graphql:schema` を実行する
2. `src/app/**/page.tsx` は、URL の値を渡すだけにする。title は `meta`（`pageMeta`）に猫の名前なしで書き、
   名前入りの title は、画面の中の `PageTitle` で読み終わった後に入れる
3. 画面では `useGraphqlQuery` で読む。読み込み中とエラーは `GraphqlQueryFallback` で表示する。
   見つからないとき（404）とログインが切れたとき（ログイン画面へ移る）は、`useGraphqlQuery` が受け持つ
4. 編集画面では `forEditing: true` を付ける（前に読んだ古い値を編集させないため）
5. フォームは `useGraphqlMutation` と `submitGraphqlForm` で保存する。画面でも同じ zod スキーマで先に確かめ、サーバーが返した
   項目ごとのエラーも同じ場所に出す。編集の入力は省略した項目を変えないため、空にした項目は null で送る
6. 一覧からの削除（接続の解除・端末のログアウトのように取り除く操作も）は `useGraphqlDelete` を使い、一覧の
   `useGraphqlQuery` が返す `reload` を渡す
   ボタンを押すだけのほかの操作（服薬歴に移すなど）は、同じ形の `useGraphqlAction` を使う
7. enum の値は GraphQL では大文字なので、表示名・フォームに使うときは `fromGraphqlEnum`、送るときは `toGraphqlEnum`
   （`src/presentation/graphql/enumValues.ts`）で変える
8. ログインしていなくても見られる画面（ヘルプ・規約など）で、ログイン中だけ出すものは `useViewer`
   （`src/presentation/auth/ViewerProvider.tsx`）で決める。ログインの要る画面では使わず、自分のデータを読む

読んだデータは型と `id` ごとに 1 つにまとまり、画面をまたいで使われる（`client/cache.ts`）。次は `cache.test.ts` で確かめている。

- クエリでは、`id` を持つ型は必ず `id` を読む
- 書き込みを足したら、応答だけでは直らない一覧（追加・削除・並び順が変わるもの）を `updates` に書く。
  猫の一覧なら、追加・編集は `refreshCatList`、削除は `removeFromCatList` を使う
  Query から直接読む一覧（`cats` など）は、追加で `refreshQuery`、削除で `removeEntity` を使う
  所属する家が変わる書き込みは、読んだものをすべて読み直させる（`refreshAll`）
- `id` を持たない型を足したら `keys` に書く
- union・interface を足したり、中の型を増やしたりしたら `possibleTypes` に書く。書かないと、`... on 型` を取り違えて、読んだデータが
  すべて null になることがある

書き込みの応答で変わった項目も読むと、同じデータを表示しているほかの画面にも反映される。

`infrastructure` と、サーバー側の `presentation`（`graphql.ts` など）は、画面から import しない。

## サーバーのログ

メインアプリのサーバー側のエラーは、`console` ではなく `logError`・`logWarning`（`src/shared/logError.ts`）で残す
（`biome.json` の `noConsole` で禁止している）。文言（`message`）と例外の名前は Tail Worker（`packages/log-forwarder`）で
外部のサービス（Mackerel）に送るため、文言は決まったものだけにし、ID・利用者の入力・外から受け取った値は `detail`
（Workers Logs だけに残る）に入れる。詳細は [`docs/deploy.md`](docs/deploy.md) の「メインアプリのエラーのログ」を参照。

## その他

- 開発コマンド・ディレクトリ構成は [`README.md`](README.md) を参照。
- DB 設計規約は [`src/db/README.md`](src/db/README.md) を参照。
- お知らせのメールの HTML のテンプレートは `packages/email`（`@canshi/email`、React Email）に置き、テキストの本文は
  `src/domain/email-notifications/emailMessage.ts` で作る。文言を変えるときは両方をそろえ、見た目を変えたときは
  `pnpm vrt:email` で確かめる。詳細は [`packages/email/README.md`](packages/email/README.md) を参照。
- メインアプリ・管理画面（`packages/admin`）・LP（`packages/lp`）などで共通の実装（デザイントークン・UI コンポーネント）は
  `packages/shared`（`@canshi/shared`）に置く。React Router・Hono などに依存しないものだけを置き、リンク・ページ移動は
  props（`linkComponent`・`navigate`）で差し込む。メインアプリの画面は今までどおり `@/components/ui`（アプリの `Link` を
  差し込んだもの）から import する。詳細は [`packages/shared/README.md`](packages/shared/README.md) を参照。
