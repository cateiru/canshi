# デプロイ

CANSHI の Cloudflare 環境へのデプロイ手順・運用設定をまとめる。`docs/plans/` の実装計画には含めず、本ファイルに集約する。

## 前提

- ホスティング：Cloudflare Workers
- 画面：React Router の SPA を `react-router build`（Vite）で静的なファイル（`build/client`）にし、Workers の静的アセットとして
  配信する（「画面の配信」節）
- サーバー：`src/worker.ts`（API・ログイン・MCP・定期実行）を `wrangler` がビルドする
- DB：Cloudflare D1
- オブジェクトストレージ：Cloudflare R2（写真・動画の本体は非公開バケットに保存）
- バックグラウンド処理：Cloudflare Workflows（定期通知のスケジュール実行・記録の出力）
- 外部アクセス制御：Cloudflare Access（プレビュー URL と管理画面。メインアプリの本番ドメインは
  Access で保護せず、アプリのログインで利用者を制限する）
- アプリ内のログイン・認可：Auth0 でログインし（誰でも登録できる）、D1 に保存する
  ログインセッション（Cookie にはセッショントークンだけを保存）で認可する。
  ユーザーは所属する「家」の猫だけを参照できる。ログインは Auth0 のメールに届くコードで行い、CANSHI は認証情報を保存しない

## 必要な Cloudflare リソース

- Workers（アプリ本体）
- Workers（管理画面、`packages/admin`）と、管理者だけを許可する Access の Self-hosted アプリケーション
- Workers（LP、`packages/lp`。静的アセットだけで、バインディングを持たない）
- D1 データベース（本番・ステージング用に分離するかは要検討）
- R2 バケット
  - メディア（写真・動画）用バケット（非公開）
- Cloudflare Workers 全体の Access 設定と許可ポリシー（プレビュー URL の保護に使う）
- Cloudflare Workflows（定期通知が実装される第2段階以降で必要）

## Cloudflare の構成の管理（OpenTofu）

Worker のデプロイ（wrangler・Workers Builds）の外で作った Cloudflare のリソースは、[`infra/`](../infra/README.md)
の OpenTofu で管理する。plan・apply は手元で行い、CI では書式と構文だけを確かめる。

- 管理する：D1（`canshi-db`・`canshi-preview-db`）、R2（`canshi-media`・`canshi-media-preview`）、Access の
  アプリケーション 4 つ（管理画面の Self-hosted アプリ・メインアプリと管理画面と LP の Worker 単位の Access）と、
  CANSHI だけが使う再利用可能なポリシー 1 つ。以前のログインの SaaS OIDC アプリとそのポリシー
  （`canshi-access-policy`）は、Auth0 への切り替え（#646）のあとに削除した
- タグを付ける：D1・R2・Access のアプリケーションに、Resource Tagging のタグ（`managed-by=opentofu`・`service=canshi`・
  `environment=production` か `preview`）
- 管理する：Email Service の送信ドメイン（`canshi.app`。Auth0 の認証のメールと、お知らせのメールを送る）
- 確かめるだけ：Bot Fight Mode が無効であること（有効なら plan で警告が出る）
- 管理しない：Worker 本体・カスタムドメイン・バインディング・Cron・シークレット（wrangler の設定と Workers Builds）、
  Workers Builds の設定（`cf builds`）、ほかのプロジェクトと共有している IdP・ポリシー・Zero Trust の組織

OpenTofu で管理しているものをダッシュボードや Cloudflare CLI（`cf`）で変えると、次の plan で差分として出て、
apply で `infra/` の設定に戻る（タグだけは plan で差分にならず、apply でも戻らない）。変えるときは `infra/` を変えて
apply する。バージョンの固定（2026-12 の HashiCorp の GitHub リポジトリへのサプライチェーン攻撃を受けた対策）・
API トークン・state・タグの扱いは [`infra/README.md`](../infra/README.md) を参照。

ログインに使う Auth0 の設定も、別のルートモジュールの [`infra/auth0/`](../infra/auth0/README.md) の OpenTofu で
管理する（「ログイン（Auth0）」節の「Auth0 の設定」）。

## 環境変数・シークレット

`docs/plans/01_project_setup.md` で用意する `.env.example` を基準に、本番用の値を Cloudflare のシークレット管理（`wrangler secret put` 等）で設定する。

- D1・R2 のバインディング名（`wrangler.toml` で定義）
- ログイン（Auth0）の設定（「ログインと家」節の「ログイン（Auth0）」を参照）
- お知らせのメールの配信停止の URL に署名する鍵（「お知らせのメール」節の「配信停止」を参照）
- OpenAI API キー（第3段階の AI 機能実装時に追加）

## デプロイ手順

- メインアプリは、Cloudflare 側の GitHub App（Workers Builds）で自動的にデプロイされる。
  `main` にマージされるとデプロイがトリガーされるため、手動で `wrangler deploy` する必要はない。
  GitHub Actions からはデプロイしない
- 管理画面（`packages/admin`）も同じく Workers Builds で、管理画面に関わるファイルが変わったときだけ
  自動でデプロイされる（「管理画面の自動デプロイとプレビュー」節）
- LP（`packages/lp`）も同じく Workers Builds で、LP に関わるファイルが変わったときだけ自動でデプロイされる
  （「LP」節）
- 画像処理（`packages/image`）も同じく Workers Builds で、`packages/image` と pnpm の lockfile・ワークスペースの設定が
  `main` で変わったときだけ自動でデプロイされる。プレビューは作らない（「画像処理（canshi-image）」節）
- 本番 D1 のマイグレーションは自動では適用されない（Workers Builds のブランチのプレビューも適用しない）。
  `pnpm db:migrate:remote`（`wrangler d1 migrations apply DB --remote`）を手動で実行したときだけ適用される
  - マージと同時に新しいコードがデプロイされるため、新しい列・テーブルを使うコードを含む PR では、
    マイグレーションの適用とマージの順序に注意する。列・テーブルを追加するだけのマイグレーションは、
    マージ前に適用しても旧バージョンのアプリはそのまま動く
  - 適用のタイミングは PR 本文に書く

未着手の検討事項:

- ステージング環境を用意するかどうか

## 本番のドメイン

ドメイン `canshi.app` は Cloudflare Registrar で取得し、同じアカウントのゾーンとして管理している。

| 用途 | ホスト名 | 設定する場所 |
| --- | --- | --- |
| メインアプリ（Worker 名 `canshi`） | `canshi.app` | `wrangler.toml` の `routes` |
| 管理画面（Worker 名 `canshi-admin`） | `admin.canshi.app` | `packages/admin/wrangler.jsonc` の `routes` |
| LP（Worker 名 `canshi-lp`） | `about.canshi.app` | `packages/lp/wrangler.jsonc` の `routes`（`packages/lp/src/site.ts` の `SITE_URL` と揃える） |

どちらも `custom_domain` として設定し、`wrangler deploy`（Workers Builds の本番のデプロイ）のときに
カスタムドメインが作られる。`wrangler deploy` は設定に書いたカスタムドメインだけを Worker に付け、
それ以外のカスタムドメインは外すため、ダッシュボードでカスタムドメインを足さない。

以前は `canshi.cateiru.dev`（メインアプリ）と `canshi-admin.cateiru.dev`（管理画面）で公開していた。
リリース前だったため、旧ドメインからのリダイレクトは用意していない。

### ホスト名を変えるときの手順

ログイン（Cookie）・PWA・Web Push の購読・MCP のトークンはホスト名ごとに分かれるため、ホスト名を
変えると、利用者はログイン・ホーム画面への追加・通知の許可・コネクタの接続をやり直すことになる。

**1. と 2. は、ホスト名を変える PR を `main` にマージする前に行う。**

1. Auth0 の CANSHI のアプリケーション（「ログイン（Auth0）」節）の戻り先（Allowed Callback URLs・Allowed Logout URLs）に、
   新しいホスト名の URL を足す。`infra/auth0` で、新しいホスト名を `app_hostname` に、古いホスト名を
   `previous_app_hostnames` に入れて apply する（古い URL はまだ消さない）。
2. 管理画面のホスト名を変えるときは、管理画面の Self-hosted アプリケーションで新しいホスト名も守る。
   2. は OpenTofu（`infra/`）で行う。新しいホスト名を `app_hostname`・`admin_hostname` に、古い管理画面のホスト名を
   `previous_admin_hostnames` に入れて apply する（`infra/README.md` の
   「ドメイン（ホスト名）を変えるとき」）。管理画面は同じアプリケーションに新旧のホスト名を入れるため、AUD は変わらない。
3. PR では `wrangler.toml` の `routes` と一緒に、お知らせのメールに載せるリンクのオリジン（`[vars]` の
   `APP_ORIGIN`）も変える。PR をマージし、`canshi` と `canshi-admin` のビルドが成功して、新しいホスト名のカスタムドメインが
   作られ、古いカスタムドメインが外れたことを確かめる。
4. Workers & Pages → `canshi` → Access で、Worker 単位の Access の対象がプレビューだけで、新しい
   ホスト名が含まれていないことを確かめる（「Cloudflare Access 設定」節）。2026-11 時点の
   `canshi - Cloudflare Workers` の対象は `preview_worker` だけで、本番のカスタムドメインは対象外。
5. 新しいゾーンの Bot Fight Mode がオフであることを確かめる（「MCP サーバー」節の「トラブルシューティング」。
   `cf bot-management get --zone <ゾーン>` の `fight_mode`。オンなら OpenTofu の plan でも警告が出る）。
6. 「Cloudflare Access 設定」節と「管理画面」節の動作確認を行う。
7. `infra/` の `previous_admin_hostnames` と `infra/auth0` の `previous_app_hostnames` を空に戻して apply し、
   管理画面のアプリケーションの古いホスト名と、Auth0 のアプリケーションの古い URL を外す。

CANSHI の Access のアプリケーションは OpenTofu で管理している（「Cloudflare の構成の管理（OpenTofu）」節）。
OpenTofu で管理していないもの（ほかのプロジェクトと共有しているポリシーなど）は、ダッシュボードのほか
Cloudflare CLI（`cf`）の `cf zero-trust access applications`（`list`・`get`・`create`・`update`・`delete`）でも操作できる。
`update` は PUT で、送らなかった項目は消えるため、`get` の結果から変える項目だけを書き換えた本文を
`--body` で送る（`policies` は `[{ "id": ..., "precedence": ... }]` の形にする）。先に `--dry-run` で
本文を確かめ、更新後にもう一度 `get` して、変えた項目以外が変わっていないことを比べる。`get` の結果には
ポリシーの対象のメールアドレスが含まれるため、ログやリポジトリに残さない。

## プレビュー（Worker Previews）

`main` 以外のブランチは、Workers Builds が [Worker Previews](https://developers.cloudflare.com/workers/previews/)
（`wrangler preview`、2026-11 時点でオープンベータ）でプレビューを作る。プレビューの URL は
`<ブランチ名>-canshi.<サブドメイン>.workers.dev` で、ブランチに push するたびに更新される。

プレビューは本番の設定（vars・バインディング・シークレット）を引き継がない。使うものは `wrangler.toml` の
`[previews]` に書き直している。

- D1 はプレビュー専用の `canshi-preview-db`、R2 はプレビュー専用の `canshi-media-preview` を使う。
  本番のデータには触れない。すべてのブランチのプレビューで同じ DB・バケットを共有する
- `DANGEROUSLY_ENABLE_DEVELOPMENT_LOGIN = "true"`（`[previews.vars]`）で、Auth0 を
  通さない開発用のログイン（メールアドレスを入力するだけでログインする）を有効にする
  （`src/infrastructure/auth/developmentLogin.ts`）
  - **このフラグは `[previews.vars]` にだけ書き、トップレベルの `[vars]` やシークレットには決して設定しない。**
    本番のドメインは Access で保護していないため、本番で有効になると誰でも任意のメールアドレスで
    ログインできてしまう
  - プレビューの URL は Workers 全体の Access で保護する（「Cloudflare Access 設定」節）。
    Access を通れる人は、プレビューでは任意のメールアドレスで（つまり誰としてでも）ログインできる
  - 同じフラグで、開発用のページ（`/dev/*`。部品の一覧・メディアのアップロードの確認など）も表示する
    （`isDevPagesEnabled`。本番では 404）
- Cron Triggers はプレビューでは動かない（`scheduled` が呼ばれない）ため、定期通知の生成・Push の送信・
  期限切れの OAuth の行の削除は行われない。Workflow（`NOTIFICATION_WORKFLOW`・`RECORD_EXPORT_WORKFLOW`）は
  本番の Workflow を共有することになるため、バインドしていない
  - 記録の出力は、Workflow がないときはリクエストの後（`waitUntil`）に同じ処理を実行する。時間の上限があるため、
    写真・動画の多い出力はプレビューでは終わらないことがある（1 時間たつと失敗として表示される）
- シークレット（VAPID 鍵・Auth0 の設定）は設定していない。Push の送信は自動的にスキップされる
- お知らせのメールのバインディング（`EMAIL`）と設定（`APP_ORIGIN`・`NOTIFICATION_EMAIL_FROM`）も書いていない。
  プレビューでは誰のメールアドレスでもログインできるため、実際のアドレスにメールを送らないようにする
- `assets`・`compatibility_*`・`observability` はトップレベルの値がプレビューにも使われる

### プレビュー用 D1 のマイグレーション

プレビュー用 D1 のマイグレーションも自動では適用されない。マイグレーションを含むブランチの
プレビューを確認するときは、手動で適用する。

```sh
pnpm db:migrate:preview
```

`wrangler d1 migrations apply` はトップレベルの `d1_databases` しか見ないため、
`wrangler.preview-migrations.toml` に同じ DB を書いて `--config` で指定している。
`wrangler.toml` の `[[previews.d1_databases]]` を変えるときは、このファイルも揃える。

すべてのブランチで同じ DB を共有するため、まだマージしていないマイグレーションを適用すると、
ほかのブランチのプレビューにも影響する。作り直したマイグレーションを適用し直したいときは、
プレビュー用 D1 を作り直してよい（本番のデータは入っていない）。

確認用のデータが要るときは、VRT のシード（`e2e/fixtures/vrt-seed.sql`）を入れると、
`e2e@example.com` でログインして VRT と同じ猫・記録を見られる。

```sh
pnpm exec wrangler d1 execute DB --remote --config wrangler.preview-migrations.toml --file=e2e/fixtures/vrt-seed.sql
```

### 初回の切り替え手順

既存の Worker は、ダッシュボードで一度切り替えるまで以前の方式（`wrangler versions upload`）で
プレビューを作る。**切り替えは元に戻せない。**

1. この設定（`[previews]`・`preview_urls = true`）を含む変更を `main` にマージし、本番にデプロイする。
   `preview_urls` は `wrangler deploy` でだけ反映される。
2. Workers & Pages → `canshi` のビルド（Workers Builds）の設定で、Worker Previews への一度だけの切り替えを行い、`main` 以外のブランチの
   デプロイコマンドを `npx wrangler preview --ignore-base-config` にする（ビルドコマンドは今のまま、`pnpm run cf:build` を使う）。
   Worker Previews ではブランチごとに設定するため、失敗するブランチがあればそのブランチの設定を確かめる。
   - ダッシュボードの Previews Base（プレビューのひな形）に本番の設定をインポートしない。`wrangler preview` は
     既定で Previews Base の設定も合わせて使うため、本番の D1・R2・Workflow が入るとプレビューから本番のデータに
     触れてしまう。`--ignore-base-config` を付け、`wrangler.toml` の `[previews]` だけを使う
     （シークレットも Previews Base に置かないため、プレビューには何も設定されない）
3. Domains → Worker URL で Preview が有効になっていることを確かめる。
4. 最初のプレビューができたら、**ログインしていないブラウザ（シークレットウィンドウなど）でプレビューの
   URL を開き、Access のログイン画面が出ることを確かめる。** 出ない場合は、開発用のログインで誰でも
   入れてしまうため、すぐに `DANGEROUSLY_ENABLE_DEVELOPMENT_LOGIN` を外す（またはプレビューを消す）。
5. 最初のプレビューのビルドのログで、バインディングが次のとおりになっていることを確かめる。
   - `DB` が `canshi-preview-db`、`MEDIA_BUCKET` が `canshi-media-preview` を指している
   - `DANGEROUSLY_ENABLE_DEVELOPMENT_LOGIN` がある
   - `NOTIFICATION_WORKFLOW`・`RECORD_EXPORT_WORKFLOW` がない
6. Access を通ったあと、`/login` に「メールアドレス（開発用）」の欄が出て、ログインできることを確かめる。

ローカルから `wrangler preview` を実行するときは、先に `pnpm cf:build` で画面をビルドする。
プレビューの名前は今のブランチ名になる（`--name` で変えられる）。

## ログインと家（ユーザー・猫の紐付け）

ログインセッションは D1 の `login_sessions` テーブルで管理する。端末は、短命なセッショントークンと、それを作り直すための
リフレッシュトークンの 2 つを持ち、DB にはそのハッシュだけを保存する（「セッションの有効期限とログアウト」）。
GraphQL・写真の配信などは、`src/server/app.ts` の経路ごとの処理（`requireSession` など）が、Cookie
（スマホアプリは `Authorization: Bearer`）のトークンを D1 と照合し、有効なログインがなければ 401 にする。
画面の HTML は利用者のデータを含まないため、誰にでも返す。画面はデータを GraphQL で読み、ログインしていなければ
`/login` へ移る（`src/presentation/auth/ViewerProvider.tsx`）。
猫は「家」に所属し、ユーザーは所属する家の猫だけを参照できる（テーブル設計は
[`src/db/README.md`](../src/db/README.md) を参照）。

### ログイン（Auth0）

`/login` のボタンは `/login/start` から Auth0 の認可エンドポイントへリダイレクトし、Auth0 でログインすると
`/login/callback` に戻る（認可コードフロー + PKCE、`src/infrastructure/auth/oidc.ts`）。誰でも登録できる
（#646。以前は Cloudflare Access の SaaS OIDC アプリで、Access のポリシーで許可したメールアドレスだけがログインできた）。

- 「ログイン・新規登録」は、`/authorize` に `connection=email` を付けて、Auth0 のパスワードレスの email 接続の画面を
  直接開く（`AUTH0_CONNECTION`）。メールアドレスを入れると 6 桁のコードが届き、それを入れるとログインできる。
  はじめてのメールアドレスなら、そのまま Auth0 のユーザーが作られる（ログインと新規登録で画面を分けない）
- ログインの方法はメールのコードだけにしている（#646）。入り口を 1 つにするため、パスワード・パスキーと Google などの
  ソーシャルログインは使わない。Auth0 では、パスキーを使う接続にはパスワードの設定も要り、パスキーとメールの
  コードを同じ接続で使う機能（Passwordless Authentication on Database Connections）は Early Access で、無料プランでは
  有効にできない（2026-12-10 にテナントで試すと `OTP authentication methods feature is not supported for this
  connection`）。Google は、本番用の OAuth クライアントを管理する手間を避けるためにやめた
- 要求するスコープは `openid email` だけで、ID トークンからはメールアドレスと `email_verified` だけを使う。
  ID トークンは RS256 で署名されたものだけを受け付ける
- **ID トークンの `email_verified` が `true` でなければログインさせない。** 誰でも登録できるため、他人のメール
  アドレスで登録した人が、そのメールアドレスの CANSHI のユーザーとしてログインするのを防ぐ。メールのコードで
  ログインしたユーザーはコードを入れた時点で `true` になるため、今は `false` にならない。ほかの接続を足したときに
  備えて確かめ、`false` なら `/login?error=unverified-email` に戻す
- CANSHI のユーザーは Auth0 のユーザー（`sub`）ではなく、確認済みのメールアドレスで結びつける
  （#646 で、`sub` で結びつける方式と比べて了承した）。Auth0 のユーザーを作り直しても、同じメールアドレスなら
  同じ CANSHI のユーザーになる
- メールアドレスは正規化（前後の空白を除いて小文字に）して `users.email` に保存し、同じユーザーかどうかも
  この値で判定する（`src/infrastructure/auth/users.ts`）。メールアドレスは画面に表示せず、
  本人も変えられない。変更はお問い合わせで受け、`pnpm user:link-email` で設定する（「メールアドレスの変更」節）
- 以前はメールアドレスをハッシュにして `users.email_hash` に保存していた。#593 で `users.email` に移し、
  `email_hash` は削除した（「メールアドレスの保存への移行手順」節）
- 初めてログインしたメールアドレスでは、ユーザーを新しく作る（家には所属しない。家への招待 URL で
  参加する）。ユーザーが 1 件もないときに最初にログインしたユーザーは管理者になる
- この端末でログアウトすると、Auth0 の `/v2/logout` を通して `/login` に戻る
  （`src/presentation/auth/logoutRedirect.ts`）。Auth0 のセッションが残ると、次に「ログイン・新規登録」を
  押したときに同じアカウントで自動的にログインし、別のアカウントに切り替えられないため。`/oidc/logout` は
  ID トークンを渡さないと確認の画面を出し、CANSHI は ID トークンを保存しないため使わない

設定する値（いずれも `wrangler secret put` で設定する。`AUTH0_DOMAIN`・`AUTH0_CLIENT_ID` は機密情報では
ないが、`wrangler.toml` の `[vars]` にない値はデプロイのたびに消えるため、シークレットにする）:

| 名前 | 内容 |
| --- | --- |
| `AUTH0_DOMAIN` | Auth0 のテナントのドメイン（`cateiru.jp.auth0.com`。スキーム・パスは付けない） |
| `AUTH0_CLIENT_ID` | Auth0 のアプリケーション `CANSHI` の Client ID |
| `AUTH0_CLIENT_SECRET` | Auth0 のアプリケーション `CANSHI` の Client Secret |

```sh
wrangler secret put AUTH0_DOMAIN
wrangler secret put AUTH0_CLIENT_ID
wrangler secret put AUTH0_CLIENT_SECRET
```

`AUTH0_*` のどれかが未設定の本番環境では、ログインボタンを押すとエラーになる（ログインせずに
使える状態にはならない）。`wrangler secret put` は今のコードで新しい版をデプロイするため、設定したあとは
デプロイされた版が main のビルドのものかを確かめる（`wrangler versions view <版の ID> --json` の
`.resources.script.etag`）。

#### アカウントの削除と Auth0 のユーザー

アカウントを削除すると（#941、`src/application/account-deletion/deleteAccount.ts`）、Auth0 のユーザーも
Management API で消す（`src/infrastructure/auth/auth0Users.ts`）。メールアドレスで探し、`email` 接続のユーザーだけを
消す。

- 本番のアプリケーション `CANSHI` の Client Credentials で、`read:users`・`delete:users` だけのトークンを受け取る。権限は
  `infra/auth0/clients.tf` で付けているため、**`infra/auth0` を apply するまで、アカウントの削除は失敗する**
  （CANSHI のデータは何も変わらず、「時間をおいて、もう一度お試しください」と出る）。追加のシークレットは要らない
- Auth0 を先に消し、成功してから CANSHI のデータを消す。CANSHI のほうが失敗しても、同じメールアドレスでログインすれば
  Auth0 のユーザーが作り直され、同じ CANSHI のユーザーに戻れる
- 失敗は `アカウントの削除で、Auth0 のユーザーを消せませんでした` のログに残る
- 開発用のログインを使う環境（開発サーバー・プレビュー）では Auth0 を呼ばない。ローカルで `CANSHI (development)` を使って
  いるときは、権限を付けていないため削除は失敗する

#### スマホアプリのログイン

スマホアプリは、アプリの中の画面ではなく端末のブラウザ（iOS の `ASWebAuthenticationSession`・Android の Custom Tabs）で
Auth0 にログインし、セッションのトークンを受け取る（#965、`src/domain/auth/appLogin.ts`）。アプリの側で OAuth の
ライブラリを使えるよう、引数・応答の名前は OAuth 2.0 の認可コードフロー（RFC 6749）と PKCE（RFC 7636）に合わせている。

1. アプリが `code_verifier` と `state` を作り、端末のブラウザで
   `/login/app?redirect_uri=app.canshi%3A%2Flogin%2Fcallback&code_challenge=...&code_challenge_method=S256&state=...` を開く。
   `redirect_uri` は `APP_LOGIN_REDIRECT_URIS` に登録したものと完全に一致するものだけを受け付け、違えば 400 で断る。
   ライブラリが付ける `client_id`・`response_type` などは見ない
2. Web と同じく Auth0 でログインし、`/login/callback` に戻る。Auth0 に登録する Callback URL は増えない。Auth0 のセッションが
   残っていても `prompt=login` で毎回ログインしてもらう（同じ URL スキームを名乗る別のアプリが、操作なしにログインを
   終えるのを防ぐため）
3. ブラウザにはセッションの Cookie を作らず、アプリの戻り先へ `?code=...&state=...` を付けて移る。コードは 1 回だけ・2 分だけ
   使え、`app_login_codes` にはハッシュだけを保存する。失敗したときは `?error=access_denied`（やめた・断られた）か
   `?error=server_error` を付ける
4. アプリが `POST /api/app/login/token`（`application/x-www-form-urlencoded`）に `grant_type=authorization_code`・`code`・
   `code_verifier`・`redirect_uri` を送ると、
   `{"access_token":"...","token_type":"Bearer","expires_in":...,"refresh_token":"..."}` を返す。使えないコードは
   `{"error":"invalid_grant"}`（400）
5. `access_token` は 1 日で切れる。切れたら（401 が返ったら）、同じところに `grant_type=refresh_token`・`refresh_token` を
   送ると、4 と同じ形で新しい 2 つを返す。前の `refresh_token` は使えなくなるため、必ず両方を保存し直す。
   `invalid_grant` が返ったら、ログインし直す

受け取ったトークンは Web のログインと同じ `login_sessions` のもので、期限と作り直しの決まりも同じ（「セッションの有効期限と
ログアウト」）。`access_token` は `Authorization: Bearer` で GraphQL（`/api/app/graphql`）などに付け、ログアウトは GraphQL の `logout` で行う。アプリは
`CANSHI/1.2.3 (iPhone; iOS 26.1)` の形の User-Agent を送り、「ログイン中の端末」では「iPhone・CANSHI アプリ」と表示する。

開発用のログインの環境（Worker Previews・`AUTH0_*` のない開発サーバー）では、Auth0 の代わりに `/login` の開発用のログインを通り、
そのユーザーでコードを渡す。

#### スマホアプリの版

公開したアプリは後から直せないため、GraphQL の互換性をどうしても保てない変更をするときに、古い版のアプリに更新を促せるように
している（#967、`src/domain/auth/appVersion.ts`）。

- `GET /api/app/compatibility` が、対応する最低の版を `{"minimumVersion":{"ios":"0.0.0","android":"0.0.0"}}` の形で返す。
  ログインは要らない。アプリは起動したときに読み、自分の版のほうが古ければ更新を促す。上げるときは `MINIMUM_APP_VERSIONS` を
  変えてデプロイする（5 分までキャッシュされる）
- アプリが GraphQL を使うたびに User-Agent を見て、変わっていれば `login_sessions.user_agent` を今のものにする。使われている版は、
  次のように数える。7 日使っていない端末は含まれない

  ```sh
  wrangler d1 execute DB --remote --command "SELECT user_agent, COUNT(*) AS sessions FROM login_sessions WHERE user_agent LIKE 'CANSHI/%' AND refresh_expires_at > unixepoch() GROUP BY user_agent ORDER BY sessions DESC"
  ```

#### Auth0 の設定

テナントは `cateiru`（`cateiru.jp.auth0.com`、日本のリージョン、無料プラン）。Auth0 CLI（`auth0`）で作り（2026-12）、
[`infra/auth0/`](../infra/auth0/README.md) の OpenTofu で管理している。変えるときはダッシュボードや Auth0 CLI ではなく
`infra/auth0/` を変えて apply する（ダッシュボードで変えると、次の apply で戻る）。

- テナント：表示名 `CANSHI`・ロゴ（`https://canshi.app/icons/icon-192.png`）・言語は日本語だけ（`enabled_locales`）、
  ログイン画面は New Universal Login で Identifier First
- ログイン画面の見た目：テーマで CANSHI のライトテーマの色・角丸・文字の大きさに合わせている（#799。テーマは
  ダークテーマに切り替わらない。`infra/auth0/README.md` の「ログイン画面の見た目」）
- アプリケーション `CANSHI`：Regular Web Application。Allowed Callback URLs は `https://canshi.app/login/callback`、
  Allowed Logout URLs は `https://canshi.app/login`、Grant Types は Authorization Code だけ、トークン
  エンドポイントの認証は `client_secret_post`。ID トークンは RS256 で、有効期限は 300 秒（ログインのときに
  検証するだけで保存しない）
- アプリケーション `CANSHI (development)`：ローカル開発でログインを確かめるためのもの。設定は `CANSHI` と同じで、
  Callback URL・Logout URL だけが `http://localhost:3000/login/callback`・`http://localhost:3000/login`。本番の
  アプリケーションには `localhost` を登録しない
- 接続：`email`（パスワードレス）だけ。メールに届く 6 桁のコードで、有効期限は 5 分。新規登録できる。
  Auth0 CLI で作ったデータベースの接続（パスワード・パスキー）と Google の接続は、使ったユーザーがいないことを
  確かめて削除した（2026-12-10）
- 攻撃の対策：ブルートフォースの対策と不審な IP の制限（既定で有効）
- 接続を使えるアプリケーションは `CANSHI` と `CANSHI (development)` だけ（Auth0 が最初に作る Default App は外す）
- メール：ログインのコードと、ログインを止めたときの知らせのメールは Auth0 が、Cloudflare Email Service の SMTP から
  `noreply@canshi.app` で送る。文面は Auth0 の既定の英語のまま（文面の変更は無料プランの対象外のため。#646 で
  了承した）。送信のサービスを設定するまでは
  Auth0 の組み込みの送信（英語の文面・差出人は `no-reply@auth0user.net`・テナント全体で毎分 10 通まで・テスト用）に
  なる（設定の手順は `infra/auth0/README.md` の「メールの送信」）

Auth0 のアプリケーションの Callback URL は登録したホスト名でしか使えないため、Workers Builds のプレビュー URL
では Auth0 でログインできない。プレビューでは代わりに開発用のログインを使う（「プレビュー（Worker Previews）」節）。

ローカル開発（`pnpm dev`）では、`AUTH0_*` が未設定なら `/login` が開発用のログイン（Auth0 を
通さず、入力したメールアドレスでログインする）になる。画面は、開いてから `/api/login/options` を読んで切り替え、
フォームは `/login/development` に送る。e2e・VRT もこれを使う。開発用のログインは
本番では使えず、
`/login/development` は 404 になる（`src/infrastructure/auth/developmentLogin.ts`）。Auth0 でのログイン画面の見た目は、開発用ページの
`/dev/login-page` で確かめられる（VRT もこれを撮る）。

ローカルで Auth0 でのログインを確かめるときは、`.dev.vars` に `CANSHI (development)` の値を `AUTH0_*` として入れ、
dev サーバーを再起動する。Client Secret は `auth0 apps show <Client ID> --reveal-secrets --json` の
`client_secret` で読める。確かめ終わったら消して再起動し、開発用のログインに戻す（e2e・VRT は開発用のログインが前提）。

### メールアドレスの保存への移行手順

メールアドレスをハッシュにして保存していると、メールアドレスを変えられない。そのため #593 で、
メールアドレスそのものを `users.email` に保存するように変えた。既存のユーザーは `email` を持たないため、
次の 3 つの段階で移す。

1. `email` 列を追加する（マイグレーション `0069`）。列と一意のインデックスを追加するだけなので、
   デプロイより前に `pnpm db:migrate:remote` で適用する。**新しいコードは `email` 列を読むため、
   適用より先にデプロイすると全ページがエラーになる。**
2. `email` を持たないユーザーのセッションを無効にして、全員をログアウトさせる。次にログインしたとき、
   `email_hash` でユーザーを見つけてメールアドレスを保存する（#625 で行った）。
3. ハッシュだけを持つユーザーがいなくなったら、`email_hash` の列（マイグレーション `0086`）と、ハッシュで探す処理・
   `EMAIL_HASH_SALT` を削除する（#626）。手順は次の節。

#### `email_hash` を削除する手順

1. ハッシュだけを持つユーザーがいないことを確かめる（0 になればよい）。残っていると、そのユーザーは
   `email_hash` を削除したあとログインできなくなる（`pnpm user:link-email` で設定すれば戻せる）。

        pnpm exec wrangler d1 execute DB --remote --command "SELECT COUNT(*) FROM users WHERE email IS NULL AND email_hash IS NOT NULL"

2. マージし、メインアプリと管理画面の両方がデプロイされるのを待つ。新しいコードは `email_hash` を読まない。
   **旧バージョンは `email_hash` を読むため、`0086` をデプロイより先に適用すると全ページがエラーになる。**
3. デプロイが済んでから、`pnpm db:migrate:remote` で `0086` を適用する。プレビュー D1 にも
   `pnpm db:migrate:preview` で適用する。
4. 使わなくなったシークレットを削除する。削除すると新しい版がデプロイされるため、`main` のビルドの版かを確かめる。

        wrangler secret delete EMAIL_HASH_SALT

### メールアドレスの変更

メールアドレスは画面からは変えられない。お問い合わせで受けたら、管理画面のユーザー一覧でユーザーの ID を
確かめ、次で設定する（別のユーザーが同じメールアドレスを使っていればエラーで止まる）。

    pnpm user:link-email --remote --user-id <ユーザー ID> --email <新しいメールアドレス>

設定したあとは、新しいメールアドレスでログインする。お知らせをメールでも受け取っているときは、お知らせも
新しいメールアドレスに届く。古いメールアドレスでログインすると、新しいユーザー
（家に未所属）が作られる。

### セッションの有効期限とログアウト

端末は 2 つのトークンを持つ（#1220、`src/domain/auth/sessionToken.ts`）。

| トークン | Cookie（https では名前に `__Host-` が付く） | 有効期間 | 使いみち |
| --- | --- | --- | --- |
| セッショントークン | `canshi-session` | 1 日 | リクエストごとにログインを確かめる |
| リフレッシュトークン | `canshi-refresh` | 7 日 | セッショントークンが切れたときに、2 つとも作り直す |

- 作り直すと 2 つとも新しくなり、期限も延びる。7 日に 1 回でも使っていれば、ログインし直さなくてよい
- 作り直しは、ブラウザではログインを確かめるところ（`src/presentation/auth/requestSession.ts` の `authenticateRequest`）で
  自動で行い、応答に新しい Cookie を付ける。画面の側では何もしなくてよい。スマホアプリは自分で作り直す（「スマホアプリのログイン」）
- 1 つ前のリフレッシュトークンは、作り直してから 5 分間は受け付け、同じ新しいトークンを返す。画面を開くと同時に送られる
  複数のリクエストや、通信が途切れて応答を受け取れなかった端末を、ログアウトさせないため
- 5 分を過ぎてから 1 つ前のリフレッシュトークンが送られてきたら、盗まれたトークンが使われているとみなして、そのログインを
  削除する（本人の端末もログインし直しになる）
- ログアウトするとログインを D1 から削除するため、ログアウト前の Cookie を使い回してもログインできない
- 利用者は設定の「アカウント設定」から、自分のセッションをすべて削除できる（すべての端末からログアウト）
- 利用者は「アカウント設定」の「ログイン中の端末」で、ログインしている端末（ログイン時の User-Agent から
  変換した端末名と、最終アクセス日として今のセッショントークンを作った日）を確認し、端末を指定してログアウトさせられる
- 特定のユーザーを強制的にログアウトさせるときは、管理画面のユーザー一覧の「すべての端末からログアウト」を
  使う（`login_sessions` テーブルからそのユーザーの行をすべて削除する）
- セッションを削除しても、MCP コネクタ（ChatGPT など）の接続は解除されない。MCP サーバーの OAuth の
  認可はセッションとは別に（`oauth_kv_entries` テーブル）保存している（「MCP サーバー」節）

### 導入時の手順（既存の猫の紐付け）

家の導入（マイグレーション `0036`）より前から登録されていた猫は、どの家にも所属しないため
アプリに表示されない。マイグレーションでユーザー・家を自動で作らないため、次の順で導入し、
デプロイ後に既存の猫を紐付ける。

1. `pnpm db:migrate:remote` でマイグレーションを適用し、メインアプリをデプロイする。マイグレーションは
   テーブルと列を追加するだけなので、先に適用しても旧バージョンのアプリはそのまま動く。逆に
   マイグレーションより先にデプロイすると、`sessions` テーブルがないためログインできない。
2. `/login` を開いてログインする。ユーザーが 1 件もなければ、管理者ユーザーが作られる。
3. `pnpm household:link --remote` を実行する。最初に登録されたユーザー（`--user-id` または
   `--email` で指定もできる）をオーナーとする家を作り
   （名前は `--name` で指定、既定は「わが家」）、家に未所属の猫をすべてその家に紐付ける。
   ユーザーがすでに家に所属している場合は、その家に紐付ける。家に未所属の支出記録（マイグレーション
   `0039` で家を決められなかったもの）と、家に未所属のごはん商品・ごはんプリセット（マイグレーション
   `0040` より前に登録したもの）も同じ家に紐付ける。ユーザーに紐付いていない Web Push の
   購読（導入前に登録したもの）も、同じユーザーに紐付ける。何度実行しても結果は変わらない。

ローカル開発の DB では `pnpm household:link --local --persist-to ./.wrangler/state` を実行する。

- 猫を新しく登録すると、ログイン中のユーザーの家に所属する。家に所属していないユーザーは猫を
  登録できない
- MCP のトークンには、同意したときにログインしていた CANSHI のユーザー ID を保存する
  （「MCP サーバー」節）

## R2 バケット（メディア）

写真・動画の本体とサムネイルは `wrangler.toml` の `[[r2_buckets]]`（バインディング名 `MEDIA_BUCKET`、バケット名 `canshi-media`）に保存する。ローカル開発では Miniflare が `.wrangler/state` 配下にエミュレートするため、バケットの作成は不要。

### 本番バケットの作成

```sh
wrangler r2 bucket create canshi-media
```

作成済みのバケット（本番・プレビュー）は `infra/storage.tf` で管理している。D1 も同じ。

- バケットは非公開のまま運用する（パブリックアクセス・カスタムドメインは設定しない）。配信はアプリの `GET /media/[assetId]` 経由で行い、ログインセッションで保護する（猫に紐付くメディアは、その猫の家のユーザーだけが取得できる）
- オブジェクトキーは `{recordType}/{recordId}/{assetId}`（元データ）と、その後ろに `.thumb.webp`（サムネイル）・`.frame`（動画からブラウザで切り出した 1 場面。サムネイルを作り終えたら消す）を付けたもの

### 上限値

1 ファイルあたりの上限と合計の保存容量は環境変数で上書きできる（既定値は画像 10 MB／動画 100 MB／合計 10 GB）。`wrangler.toml` の `[vars]` またはダッシュボードで設定する。

```toml
[vars]
MEDIA_MAX_IMAGE_BYTES = "10485760"
MEDIA_MAX_VIDEO_BYTES = "104857600"
MEDIA_STORAGE_LIMIT_BYTES = "10737418240"
```

- 1 ファイルの上限は、画面でもファイルを選んだときに確かめている。画面は既定値（`src/domain/media/limits.ts` の
  `DEFAULT_MEDIA_LIMITS`）を使い、環境変数を読めないため、1 ファイルの上限を既定より上げるときは既定値も変える
- 合計容量は `media_assets.size_bytes` と `thumbnail_size_bytes` の合計で判定する。R2 の実使用量とは独立した値のため、R2 側のオブジェクトを直接操作した場合はずれる
- Workers のメモリ上限（128 MB）の都合上、動画の上限を 100 MB より大きくすることは推奨しない。アップロード時にリクエスト本体をメモリに展開するため、大きすぎる値はメモリ不足で失敗する
- Workers はメモリ上限（128 MB）の都合上、元画像をデコードしない。サムネイルは `canshi-image`（「画像処理（canshi-image）」を参照）が作る。画素数の上限（5,000 万画素）を超える画像も受け付け、サムネイルの代わりに元の画像を表示する

### 容量の監視

- ダッシュボードの R2 ページでバケットの使用量を確認する。R2 の無料枠（10 GB／月）を超えないよう、`MEDIA_STORAGE_LIMIT_BYTES` は無料枠以下に保つ
- 記録・猫の削除時にアプリが R2 のオブジェクトも削除するが、R2 の削除だけ失敗した場合は `media_assets` 行が残る（再度削除すれば片付く）。行の削除後に R2 側だけ残る孤立オブジェクトは発生しない設計だが、念のため定期的に `wrangler r2 object list` 等で確認する

## レート制限

共有の資源（D1・R2・保存容量・外部への送信）を短い時間に使い切られないよう、
[Workers Rate Limiting](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/)
で主な経路を制限している（#704）。バインディングは `wrangler.toml` の `[[ratelimits]]` に、何ごとに数えるかは
`src/domain/rate-limits/rateLimitPolicy.ts` にまとめている。

- 未ログインで呼べる経路（DCR・OAuth のトークン・同意画面・ログイン・スマホアプリのログインのコードの交換）は、送信元の IP アドレス
  （`CF-Connecting-IP`。IPv6 は /64）ごとに、`src/worker.ts` で D1 を読み書きする前に数える。開発サーバー（`pnpm dev`）は
  `src/worker.ts` を通らないため数えない
- ログインしてから使う経路（写真・動画のアップロード、`/mcp`・`/api/v2`・GraphQL の `/api/app/graphql`、API トークン・招待 URL の発行、
  通知の登録・テスト通知・テストメール、記録の出力、お問い合わせの送信）は、ユーザーごとに数える。アップロードは大きさで重みを付ける（5 MiB ごとに 1）
- 超えたときは 429 と `Retry-After: 60` を返す。API（`/api/v2`）では、アクセス履歴にも残さない。
  GraphQL はエラーの `extensions.code` を `RATE_LIMITED` にする
- 数は Cloudflare のロケーションごとのおおよその値で、厳密な上限ではない。バインディングがない・数を確かめられない
  ときは制限しない
- 上限を変えるときは `wrangler.toml` の `limit` を変える。`period` は 10 か 60（秒）だけで、`Retry-After` の秒数
  （`RATE_LIMIT_PERIOD_SECONDS`）と揃える。`[previews]` にも同じ値を書く
- `namespace_id` はアカウントの中で一意の整数で、同じ ID のバインディングは数を共有する。本番（7040xx）と
  プレビュー（7041xx）で分けている
- 制限した回数はダッシュボードに出ないため、Workers Logs で 429 の応答を調べる

## Cloudflare Access 設定

Cloudflare ダッシュボードの Workers & Pages で、Workers 全体を保護する設定を `All traffic` として設定済み（2026-09 時点）。この設定により、既存・新規 Worker の本番 URL とプレビュー URL へのリクエストは、Worker が実行される前に Access で評価される。

メインアプリ（Worker 名 `canshi`）は、Worker 単位の Access の対象をプレビューだけ（**Previews only**。Zero Trust では `canshi - Cloudflare Workers`、destination が `preview_worker`）にして、本番のカスタムドメイン（`canshi.app`）を Access の対象から外している（2026-11 に確認）。本番ドメインでは、アプリのログイン（Auth0。「ログインと家」節を参照）で利用者を確かめる。

- 画面の HTML・JavaScript は、利用者のデータを含まない静的なファイルで、ログインしていなくても取得できる。データを返す GraphQL・写真の配信などは、`src/server/app.ts` の経路ごとに D1 のログインセッションを確認する。ログインしていない人が画面を開くと、`src/domain/auth/publicPaths.ts` に挙げた画面（`/login`・ヘルプなど）のほかは、ブラウザがログイン画面へ移す
- 本番は誰でも登録できる（Auth0 で確認したメールアドレスがあればユーザーが作られる）。以前は Access の SaaS OIDC アプリのポリシー（`canshi-access-policy`）で利用者を絞っていた
- プレビュー URL は、引き続き Workers 全体の Access で保護する。プレビューは本番とは別の D1・R2 を使うが、開発用のログイン（`DANGEROUSLY_ENABLE_DEVELOPMENT_LOGIN`）で誰としてでもログインできるため、Access で利用者を絞る必要がある（「プレビュー（Worker Previews）」節）
- `workers.dev` は無効にしている

LP（Worker 名 `canshi-lp`）も同じく、Worker 単位の Access の対象をプレビューだけ（Zero Trust では `canshi-lp (preview)`、
`infra/access.tf` の `lp_preview`）にして、本番のカスタムドメイン（`about.canshi.app`）を誰でも開けるようにしている。
LP は誰でも見られる紹介ページで、ログインも D1 も持たない。

アプリケーション内で `Cf-Access-Jwt-Assertion` を検証する処理や、そのための Team ドメイン・Audience タグの環境変数は持たない。

### 設定の確認

1. Cloudflare ダッシュボードの Workers & Pages を開く。
2. Overview の **Protect all Workers** で、保護対象が **All traffic** になっていることを確認する。
3. Workers 全体の Access に適用されているポリシーが、意図したユーザーまたはグループだけを許可していることを確認する。
4. Workers & Pages から CANSHI の Worker を開き、Access の対象から外しているのが本番のカスタムドメインだけであること、プレビュー URL が保護されていること、`workers.dev` が無効であることを確認する。
5. Zero Trust の Access controls > Applications で、CANSHI のホスト名・パスに対する、意図しない公開設定や Bypass ポリシーがないことを確認する。

Access の設定は、ホスト名・パス単位、Worker 単位、Workers 全体の順に具体的なものが優先される。Workers 全体を保護していても、より具体的な設定で公開するとその経路が保護されないため、設定変更時は手順 4・5 も確認する。

### 利用者を止めるとき

本番は誰でも登録できるため、許可するユーザーの一覧は持たない。特定の利用者を止めるときは、Auth0 でその
メールアドレスのユーザーをブロックし、管理画面（`admin.canshi.app`）でそのユーザーを「すべての端末から
ログアウト」させる。Auth0 のユーザーを削除すると、同じメールアドレスで新しく登録して、同じ CANSHI のユーザーと
してまたログインできるため、削除せずにブロックする。

### 動作確認

- ログアウト状態で本番のカスタムドメインを開き、Access の画面ではなく CANSHI のログイン画面（`/login`）が表示されることを確認する
- ログアウト状態または許可対象外のアカウントでプレビュー URL を開き、Access のログイン画面または拒否画面が表示されることを確認する
- 本番の `/login` から Auth0 でログインし、CANSHI を利用できることを確認する
- Worker や公開経路を追加したとき、および Access ポリシーを変更したときは再確認する

詳細は [Cloudflare Access for Workers](https://developers.cloudflare.com/workers/configuration/cloudflare-access/) と [Access policies](https://developers.cloudflare.com/cloudflare-one/access-controls/policies/) を参照する。

## Web Push（VAPID 鍵）

`29` の Web Push 送信（`src/infrastructure/push/`）に使う VAPID 鍵ペアは、デプロイ環境ごとに1回生成する。

```sh
pnpm vapid:generate
```

出力される2つの値の扱いが異なる点に注意する。

- `NEXT_PUBLIC_VAPID_PUBLIC_KEY`：クライアント（`PushSubscriptionToggle`）に埋め込まれるため、**ビルド時**に読める場所（`pnpm cf:build` を実行する環境の `.env.production.local` や CI の環境変数）に設定する必要がある。あわせて実行時（`src/workflows/notification.ts` が Push 送信に使う）にも必要なので、`wrangler secret put` でも設定する
- `VAPID_PRIVATE_KEY`：サーバー側だけで使う秘密鍵。`wrangler secret put` で設定する（クライアントに公開してはいけない）
- `VAPID_SUBJECT`：RFC 8292 が要求する連絡先（`mailto:` の管理者アドレスなど）。`wrangler secret put` で設定する

```sh
wrangler secret put NEXT_PUBLIC_VAPID_PUBLIC_KEY
wrangler secret put VAPID_PRIVATE_KEY
wrangler secret put VAPID_SUBJECT
```

いずれかが未設定の環境では、通知の生成（`28`）は動作するが Push 送信は自動的にスキップされる（`getVapidKeys` が `null` を返す）。

ローカル開発では `.dev.vars`（Git 管理対象外）に同じ3つを設定する。`NEXT_PUBLIC_VAPID_PUBLIC_KEY` は、画面に埋め込むため（`vite.config.mts` の `envPrefix`）`.env` にも追記する（`.env.example` 参照）。

## お知らせのメール

お知らせは、メールでも受け取るユーザー（`email_subscriptions` に行があるユーザー）に、Cloudflare Email Service
（Email Sending）で送る（`src/application/email-notifications/`、#717）。Push と同じ定期実行（「エントリポイントと定期実行」節）の
中で送り、1 回の実行につきユーザーごとに 1 通にまとめる。

- 差出人は `noreply@canshi.app`。送信ドメインは `infra/email.tf` で作ってあり、ログインのコードのメール（Auth0）と共通
- `wrangler.toml` の `[[send_email]]`（`EMAIL`）で送る。送信に API トークンは要らない。差出人は
  `allowed_sender_addresses` で `noreply@canshi.app` だけに絞っている
- `[vars]` の `APP_ORIGIN` はメールに載せるリンクのオリジン、`NOTIFICATION_EMAIL_FROM` は差出人。バインディングと
  この 2 つのどれかがない環境（プレビュー）では送らない
- シークレットの `EMAIL_UNSUBSCRIBE_SECRET`（下の「配信停止」）がないときも、止める方法のないメールになるため送らない
- ローカル（`wrangler dev`）では実際には送らず、内容がログとファイルに出る
- 本文は、HTML とテキストの両方を送る（#917。HTML を表示しないメールアプリではテキストが出る）。HTML は
  `packages/email`（React Email のテンプレート）で、送るときに Workflow の中で作る
  （`src/infrastructure/email-notifications/emailHtml.ts`）。作れなかったときは、エラー
  「お知らせのメールの HTML を作れなかったため、テキストだけで送ります」を残してテキストだけで送る
- メールのロゴは、メインアプリの `/icons/icon-192.png` を読み込む。このファイルを消したり、ログインしないと
  開けないようにしたりしない
- メインアプリは `packages/email` を使うため、メインアプリの Workers Builds の Build watch paths の Exclude に
  `packages/email/*` を入れない

### 配信停止

メールの `List-Unsubscribe` ヘッダーと本文の最後に、ログインしなくてもそのユーザーのメールを止められる URL を
載せている（#916）。

| URL | 使うところ | 動き |
| --- | --- | --- |
| `/unsubscribe/<トークン>/one-click` | `List-Unsubscribe` ヘッダー | メールアプリの「配信停止」からの POST で、すぐに止める（RFC 8058 の One-Click。`List-Unsubscribe-Post` も付ける）。ブラウザで開いたときは下のページへ送る |
| `/unsubscribe/<トークン>` | 本文の最後 | 止めるかを確かめるページ。リンクの検査や先読みで止まらないよう、ボタンを押したときに止める |

- トークンは、ユーザーの ID を HS256 で署名した JWT
  （`src/infrastructure/email-notifications/unsubscribeToken.ts`）。できるのはメールを止めることだけで、
  古いメールからも止められるよう期限は付けない
- 署名の鍵は `EMAIL_UNSUBSCRIBE_SECRET`（32 文字以上）。デプロイ環境ごとに 1 回、乱数で作って設定する

  ```sh
  openssl rand -base64 48 | wrangler secret put EMAIL_UNSUBSCRIBE_SECRET
  ```

- 鍵がない・短すぎると、お知らせのメールは止まり、「EMAIL_UNSUBSCRIBE_SECRET がないか短すぎるため、お知らせのメールを
  送れません」のエラーがログに残る。ローカル（`pnpm dev`・`wrangler dev`）では、未設定なら開発用の鍵を使う
- **鍵を変えると、それまでに送ったメールの URL がすべて使えなくなる。** 漏れたときのほかは変えない
- URL を含むリクエストのログは、Mackerel にはトークンを伏せて送る（`packages/log-forwarder/src/otlp.ts`）
- メールアプリが「配信停止」を出すには、2 つのヘッダーが DKIM の署名に含まれている必要がある。ヘッダーを変えたときは、
  テストメールの原文（Gmail の「メッセージのソースを表示」）で、`DKIM-Signature` の `h=` に `List-Unsubscribe` と
  `List-Unsubscribe-Post` が入っていて、DKIM が `PASS` になっていることを確かめる

### 送信の上限

送信の上限は Cloudflare のアカウントごとで、2026-12 時点で 1 日 200 通。**ログインのコードのメールと分け合うため、
お知らせで使い切ると誰もログインできなくなる。** お知らせはテストメールを含めて直近 24 時間に 100 通まで
（`src/domain/email-notifications/defaults.ts` の `MAX_EMAILS_PER_DAY`）にしている。

- 上限に達すると「お知らせのメールが 1 日の上限に達しています」の警告がログに残り、送れなかったお知らせは、24 時間
  以内に空きができれば送る。この警告が出るようになったら、Cloudflare のダッシュボードの Limits から上限の引き上げを
  申請し、上がった分に合わせて `MAX_EMAILS_PER_DAY` を上げる
- 料金は、Workers の Paid プランでは 1 か月 3,000 通まで含まれ、超えた分は 1,000 通ごとに $0.35

### 送れなかったとき

- 上限・一時的なエラーなど、Email Service がエラーコードを付けて断ったときは、次の定期実行で送り直す（24 時間まで）。
  エラーコードは Workers Logs の「お知らせのメールの送信に失敗しました」の詳細に残る
- 届かなかった（ハードバウンス）・迷惑メールとして報告されたアドレスは、Email Service が送信を止める
  （`E_RECIPIENT_SUPPRESSED`）。止められたアドレスには**ログインのコードのメールも届かなくなる**ため、問い合わせが
  来たら、ダッシュボードの Email Sending の Suppressions から外す
- 通信の途中で切れたなど、受け付けられたか分からないときは、二重に送らないよう送り直さない

## 画面の配信

画面（`src/app`）は、`react-router build` で `build/client` に書き出した静的なファイルを、Worker を通さずに配信する
（`wrangler.toml` の `[assets]`）。利用者のデータは入れず、すべてブラウザから GraphQL で読む。

| URL | 返すもの | 決めている場所 |
| --- | --- | --- |
| ヘルプ・利用規約・プライバシーポリシー（差分のページを含む）・`/offline` | 本文まで入った HTML | `react-router.config.ts` の `prerender` |
| ほかの画面（`/cats/*` など） | どの URL でも同じ `index.html`。中身はブラウザで描く | `public/_redirects` |
| `/api/*`・`/media/*`・`/login/start`・`/mcp` など | Worker の応答 | `wrangler.toml` の `run_worker_first`（`src/server/paths.ts` の `WORKER_PATHS`） |
| 存在しない URL | `index.html` と同じ中身を 404 で返す（HTML を求めていなければ、短い文） | `src/server/pages.ts` |

- 画面・サーバーの経路を足したときの設定の漏れは、`src/server/delivery.test.ts` で見つける
- 記録などが見つからないページと、本番の `/dev/*` は、画面では 404 の表示になるが、応答は 200 になる
- `Cache-Control` は `public/_headers` に書く。名前に中身のハッシュが入る `/assets/*` は 1 年、イラストとアイコンは 1 日。HTML は
  書かず、毎回 ETag で確かめる既定のままにする
- デプロイすると、前の版の `/assets/*` は消える。前の版を開いたままの画面が、まだ読んでいない JavaScript を読めなかったときは、
  ページごと読み直す（`src/presentation/navigation/staleAssets.ts`）
- 開発サーバー（`pnpm dev`）は、上の設定を使わない。配信を確かめるときは `pnpm cf:preview` を使う

## エントリポイントと定期実行

`wrangler.toml` の `main` は `src/worker.ts` を指す。API・ログイン・MCP などの `fetch` に加えて、`scheduled`（`[triggers] crons`、15分ごと）と Workflow のクラス（`NotificationWorkflow`・`RecordExportWorkflow`、`[[workflows]]`）を export する。デプロイ後、cron トリガーが実際に有効になるまで最大15分のグローバル伝播遅延がある。

ローカルでの動作確認手順は [`README.md`](../README.md#web-push通知) を参照。

## MCP サーバー（外部 AI エージェント連携）

`docs/plans/32_mcp_oidc_overview.md` の方針に基づき、ChatGPT などの外部 AI エージェントが
CANSHI のデータを参照できる MCP サーバーを、メインアプリの Worker の `/mcp` で公開している
（`src/presentation/mcp/`）。コネクタに登録する URL は `https://canshi.app/mcp`。
認可サーバーの実装は `@cloudflare/workers-oauth-provider` で、ログインはメインアプリの
ログイン（セッション）をそのまま使う。

- `src/worker.ts` が、サーバー（`src/server/app.ts`）を `OAuthProvider` で包む。`/mcp`（アクセストークンで
  保護）・`/oauth/token`・`/oauth/register`（DCR）・`/.well-known/oauth-*` は、
  サーバーに渡さずに処理する
- `/oauth/authorize` は同意画面。Worker が認可リクエストを検証してから、画面
  （`src/presentation/mcp/McpConsentPage.tsx`）を開き、画面は `/oauth/consent` を同じクエリで呼んで、
  検証済みの内容（アプリの名前・接続先・許可する範囲）を読む。未ログインならログイン画面へ送り、ログイン後に
  同意画面へ戻る。「許可する」を押すと、ログイン中のユーザーの ID をトークンに保存して認可を完了する
  （`src/presentation/mcp/authorize.ts`）。DCR は誰でも呼べるため、一度許可したクライアントでも
  毎回同意画面を表示する
- クライアントの登録は、MCP の 2026-07-28 版で推奨される Client ID Metadata Document（CIMD、
  クライアントの情報を置いた HTTPS の URL を `client_id` にする方式）と、従来の Dynamic Client
  Registration（DCR、`/oauth/register`）の両方を受け付ける。CIMD の文書を取得するため、
  `wrangler.toml` の互換性フラグに `global_fetch_strictly_public` を入れている。CIMD のクライアントは
  同じアプリのすべての接続で `client_id` が同じため、接続ごとの読み取りの範囲もアプリごとに共有する
- アクセストークンは MCP サーバーの URL（`https://canshi.app/mcp`、RFC 8707 の resource）に
  紐づける（`src/worker.ts` の `resourceMetadata`、オリジンごとに決める）。
  `@cloudflare/workers-oauth-provider` を 0.10 系から 1 系へ上げたとき、これと違う resource に
  紐づいていた接続は、トークンの更新で `invalid_grant` になり、一度だけ接続し直しになる
- MCP のツールは、トークンに保存したユーザーの家の猫だけを返す
- クライアント登録・認可・トークンは D1 の `oauth_kv_entries` テーブルに保存する。
  `@cloudflare/workers-oauth-provider` は Workers KV（`env.OAUTH_KV`）に保存する作りのため、
  KV と同じ操作を D1 で実装したもの（`src/infrastructure/mcp/d1KvStore.ts`）を `OAUTH_KV` として渡している。
  期限切れの行は定期実行（15 分ごとの `scheduled`）で削除する
- MCP サーバーは MCP の 2026-07-28 版の仕様に沿ってセッションを持たず、リクエストごとに
  作り直して応答する（`src/presentation/mcp/agent.ts`、MCP の SDK v2 と `agents` の
  `createMcpHandler()`）。2025-11-25 版など `initialize` で始めるそれより前の版のクライアントにも、
  同じくセッションを持たずに応答する
- 以前はセッション状態を Durable Object（`CanshiMcp`、バインディング名 `MCP_OBJECT`）に
  保存していた。使わなくなったため、`wrangler.toml` の `[[migrations]]`（tag `v2`）で削除する。
- メインアプリの本番ドメインは Access で保護していないため、`/mcp` などには Access のログイン画面を
  挟まずに到達できる。プレビュー URL は Access で保護しているため、プレビューでは MCP を使えない

開発サーバー（`pnpm dev`）は `src/worker.ts` を通らないため、`/mcp` と同意画面は使えない。ローカルで確認するときは
`pnpm cf:preview` で起動する。

以前は別の Worker（`packages/mcp-server`、Worker 名 `canshi-mcp`、`mcp.canshi.cateiru.dev`）で
動かし、Cloudflare Access の SaaS OIDC アプリでログインしていた。メインアプリへ移したあとは
使わないため、Worker（とカスタムドメイン）を削除し、そのとき作った MCP 用の SaaS OIDC アプリと
`mcp.canshi.cateiru.dev/callback` の Redirect URL、旧 Worker の KV Namespace（`OAUTH_KV`）も
不要になる。コネクタは新しい URL で接続し直す。

### トラブルシューティング

#### ChatGPT からの接続だけ `Dynamic client registration failed: registration endpoint returned 403` になる

`POST /register`（DCR）を curl 等で直接叩くと成功するのに、ChatGPT のカスタム
コネクタから接続しようとすると DCR が `403` で失敗する場合、**Cloudflare の
Bot Fight Mode が ChatGPT からのリクエストをブロックしている**可能性が高い。

- `@cloudflare/workers-oauth-provider` のコードには DCR 失敗時に `403` を返す
  経路が存在しない（バリデーションエラーは `400` 系）ため、アプリケーション側の
  問題ではなく Cloudflare のエッジで止められている、という切り分けができる
- 同種の事例（[solectrus/solectrus の MCP.md](https://github.com/solectrus/solectrus/blob/develop/docs/MCP.md#troubleshooting)）でも、Claude は通るが ChatGPT だけ弾かれる、
  という同じ症状が報告されている
- **無料プランの Bot Fight Mode はパス単位で除外できない**ため、対処は以下のいずれか
  - **Free プラン**: ゾーン全体で Bot Fight Mode をオフにする
    （Cloudflare ダッシュボード → 対象ゾーン → Security → Bots）。
    CANSHI の本番は以前の `cateiru.dev` ゾーンでこの方法で解決したため、`canshi.app` ゾーンでも
    オフにする
  - **Pro プラン以上**: Super Bot Fight Mode に切り替え、
    `/mcp`・`/oauth/*`・`/.well-known/oauth*` にスキップルールを追加する

## API

設定の「外部接続」の「APIトークン」で発行したトークンで使う API を、メインアプリの `/api/v2` で公開している
（`src/presentation/api/routes.ts`）。`/mcp` と違って `pnpm dev` でも使える。

- `/api/v2/graphql`：画面と同じ GraphQL の定義のうち、公開すると決めたものだけを使える。`POST` の JSON だけを受け付ける
  - ブラウザで開くと、API を試す画面（GraphiQL）を返す。ファイルは CDN から読まず、ビルドのときに `@graphql-yoga/graphiql` から
    写したもの（`/graphiql/*`、`scripts/viteGraphiql.mts`）を静的なファイルとして配信する
- `/api/v2/schema.graphql`・`/api/v2/schema.json`：公開しているスキーマ。トークンなしで読める
- `/api/v2/media/uploads`：記録に付ける写真・動画の下書きのアップロード（multipart/form-data の `file`。動画は `thumbnail` も）
- `/api/v1`：前の版（REST）。#1126 で終了し、410 と新しい API の案内だけを返す
- ログインの Cookie ではなくトークンで認証する。トークンは発行したユーザーとして動き、書き込みは許可したトークンだけができる
- 本番ドメインは Access で保護していないため、Access のログイン画面を挟まずに到達できる。プレビュー URL は Access で
  保護しているため、プレビューの API を外部から呼ぶことはできない
- Bot Fight Mode をオンにすると、curl などからのリクエストがブロックされうる（「MCP サーバー」節の「トラブルシューティング」）
- アクセスの履歴（`api_access_logs`）は、トークンを削除するまで残る。GraphQL はどの操作でも URL が同じため、`path` に
  実行した項目の名前を添える（`/api/v2/graphql#cats,createPoopRecord`）。調べるときは D1 を直接読む

  ```sh
  pnpm wrangler d1 execute DB --remote --command \
    "SELECT created_at, method, path, status, ip_address, user_agent FROM api_access_logs WHERE api_token_id = '<トークンの ID>' ORDER BY created_at DESC LIMIT 100"
  ```

## 管理画面

運用者向けの管理画面を、メインアプリとは別の Cloudflare Workers（`packages/admin/`、Worker 名
`canshi-admin`）として用意している。公開ホスト名は `admin.canshi.app`
（`packages/admin/wrangler.jsonc` の `routes` で `custom_domain` として設定。本番の `workers.dev` は
作らない。Worker Previews の URL だけは workers.dev に作る。「管理画面の自動デプロイとプレビュー」節）。メインアプリと同じ D1（`canshi-db`）と R2（`canshi-media`）を直接参照し、
ユーザー・家の一覧を閲覧できる。書き換えるデータは次のものだけ。

- ユーザーをすべての端末からログアウトさせる操作で削除するログインセッション（`login_sessions` テーブル）
- 家のメンバーの追加・削除（`household_members` テーブル）
- 共通のごはん商品の登録・編集・削除（`catalog_food_products` テーブルと、その画像の `media_assets`
  の行・R2 のオブジェクト）

アクセス制御は Cloudflare Access に任せ、アプリ内では認証しない。管理画面は家ごとの絞り込みを
せず全ユーザー・全家の情報を表示するため、メインアプリの利用者（家族など）を含む Workers 全体の
Access のポリシーではなく、**管理者だけを許可する専用のポリシー**で保護する。

`admin.canshi.app` の Self-hosted アプリケーションを作れば、Workers 全体の Access より
具体的な設定として優先される（「Cloudflare Access 設定」節）。また、以前の MCP サーバーの
カスタムドメイン（`mcp.canshi.cateiru.dev`）には Workers 全体の Access が適用されなかったため、
Workers 全体の Access だけには頼れない。Self-hosted アプリケーションは
**デプロイする前に**作る（デプロイしてから作ると、それまでの間に一覧が誰にでも見えてしまう）。

### 初回の公開手順

1. Zero Trust の Access controls > Policies で、管理者（運用者）だけを Include するポリシーを作る。
   Workers 全体の Access に適用している、メインアプリの利用者全員を許可するポリシーは使わない。
2. Access controls > Applications で **Self-hosted** アプリケーションを追加し、ドメインに
   `admin.canshi.app` を指定して、1. のポリシーだけを付ける。
3. `pnpm --filter @canshi/admin run deploy` でデプロイする（カスタムドメインも作成される）。
4. すぐに次の動作確認を実施する。

### 動作確認

- ログアウト状態で `https://admin.canshi.app/` を開き、Access のログイン画面が表示される
  ことを確認する（一覧が表示されたら、直ちに Worker を削除する）
- 管理者ではないメインアプリの利用者のアカウントで認証し、拒否されることを確認する
- 管理者のアカウントで認証し、ユーザー・家の一覧を閲覧できることを確認する
- Access のポリシーやアプリケーションを変更したときは再確認する

管理画面のコードはマイグレーションを持たない。管理画面はメインアプリの Drizzle スキーマ（`src/db/schema`）を
import して D1 を読み書きするため、メインアプリのマイグレーションで列名を変えたときは、管理画面も
デプロイし直す（Build watch paths に `src/db/schema/*` を含めておけば自動でビルドされる）。

### 管理画面の監査ログ

管理画面の書き込みの操作（ユーザーの権限の変更・すべての端末からのログアウト・家のメンバーの追加と削除・
共通のごはん商品の登録と編集と削除・リクエストの完了・お問い合わせへの返信と解決済み・クローズにする操作・
お知らせの送信）は、操作した人（Access で認証した
人のメールアドレス）・操作の種類・対象の ID・日時・結果を監査ログに残す。D1 の負荷を増やさないよう D1 には
書かず、`canshi-admin` の Workers Logs と、Tail Worker で送る Mackerel のログに残す（「ログの転送（Mackerel）」節）。
項目と、操作した人の読み方は [`packages/admin/README.md`](../packages/admin/README.md) の「監査ログ」節を参照。

#### 設定の手順

1. 「ログの転送（Mackerel）」節の初回の設定手順で、`canshi-log-forwarder` をデプロイし、`MACKEREL_API_KEY` を
   設定する。管理画面の `wrangler.jsonc` の `tail_consumers` がこの Worker を指すため、**先に行わないと管理画面の
   デプロイが失敗する**。
2. 操作した人を読むためのシークレットを `canshi-admin` に設定する（`AUTH0_DOMAIN` と同じく機密情報では
   ないが、`wrangler.jsonc` の `vars` にない値はデプロイのたびに消えるため、シークレットにする）。

   | 名前 | 内容 |
   | --- | --- |
   | `ACCESS_TEAM_DOMAIN` | Zero Trust のチームのドメイン（`<チーム名>.cloudflareaccess.com`。Cloudflare CLI の `cf zero-trust organizations list` の `auth_domain`） |
   | `ACCESS_AUD` | 管理画面を守る Access のアプリケーションの Application Audience (AUD) Tag を、カンマでつないだもの。`admin.canshi.app` の Self-hosted アプリケーションと、プレビュー・バージョンの URL を守る Worker 単位の Access の 2 つ（`cf zero-trust access applications list` の `aud`）。バージョンの URL は本番の D1 を使うため、Worker 単位の Access も含める |

   ```sh
   pnpm --filter @canshi/admin exec wrangler secret put ACCESS_TEAM_DOMAIN
   pnpm --filter @canshi/admin exec wrangler secret put ACCESS_AUD
   ```

   Access のアプリケーションを作り直したときは `ACCESS_AUD` も設定し直す（古いままだと、操作した人が
   `null`（`actorError` が `invalid:ERR_JWT_CLAIM_VALIDATION_FAILED`）になる）。
3. 管理画面で書き込みの操作をし、下の方法で監査ログが届き、`actor` に自分のメールアドレスが入っていることを確かめる。

#### 参照の仕方

- **Mackerel**（30 日保存）：ログの画面でサービス `canshi` / `canshi-admin` を選ぶ。レベルの絞り込みは既定で
  ERROR・WARN だけなので INFO も選び、`event` が `admin.audit` のログに絞り込む。`actor`・`action` などのキーでも
  絞り込める。断った・失敗した操作（`status` が 400 以上）は WARN になっている
- **Workers Logs**：`canshi-admin` の Observability で、`event` が `admin.audit` のログを探す（保存期間は Workers Logs の
  期間。Mackerel に送れなかったものもここには残る）

本番で `actor` が `null` の成功した操作があれば、Access を通らずに操作されたおそれがあるため、`actorError` と
Access のログを調べる。

#### 残らないことがある場合

漏れなく残すことは保証しない。次のときは Mackerel に残らないことがある。

- Mackerel や Cloudflare の障害で `canshi-log-forwarder` が送れなかったとき（`canshi-log-forwarder` の Workers Logs に
  理由が残る）、ログが切り詰められたとき、Tail Worker が動けなかったとき。Workers Logs には残る
- Access より手前で断られた送信は管理画面に届かないため、監査ログには残らない。Zero Trust の Access のログで追う
- プレビュー（Worker Previews）の操作は Mackerel に送らない（`tail_consumers` は `previews` に引き継がれない）。
  Workers Logs には残る

### 管理画面の自動デプロイとプレビュー

管理画面も、メインアプリと同じく Cloudflare 側の GitHub App（Workers Builds）でデプロイする。
GitHub Actions からはデプロイしない。`canshi-admin` の Worker を同じリポジトリにつなぎ、
ビルドの対象のパス（Build watch paths）で `packages/admin` などが変わったときだけビルドする。

- `main` にマージされ、管理画面に関わるファイルが変わっていれば、`wrangler deploy` で本番にデプロイされる
- `main` 以外のブランチで管理画面に関わるファイルが変わっていれば、Worker Previews（`wrangler preview`）で
  プレビューが作られる。URL は `<ブランチ名>-canshi-admin.<サブドメイン>.workers.dev`
- プレビューは本番のバインディングを引き継がない。`packages/admin/wrangler.jsonc` の `previews` で、
  メインアプリのプレビューと同じプレビュー専用の D1（`canshi-preview-db`）・R2（`canshi-media-preview`）を
  使う。本番のデータには触れない。プレビュー用 D1 のマイグレーションはメインアプリの
  `pnpm db:migrate:preview` で適用する（「プレビュー用 D1 のマイグレーション」節）
  - プレビュー用 D1 はメインアプリのプレビューと共有するため、管理画面のプレビューで行った書き換え
    （ユーザーの権限・家のメンバー・共通のごはん商品など）は、メインアプリのプレビューにも反映される
- 管理画面はアプリ内で認証しないため、プレビューの URL・バージョンの URL も管理者だけに見せる。
  `canshi-admin` の Worker 単位の Access（**Previews only**。Zero Trust では
  `canshi-admin - Cloudflare Workers`、destination が `preview_worker`）に管理者だけを許可するポリシーを
  付けて保護する。本番のカスタムドメインは `admin.canshi.app` の Self-hosted アプリケーションが守る

`wrangler.jsonc` の `preview_urls` は `wrangler deploy`（本番のデプロイ）のときだけ反映される。

#### 初回の設定手順

**1. と 2. は、`preview_urls: true` を含む変更を `main` にマージする前に行う。**
先にマージすると、Workers 全体の Access（メインアプリの利用者全員を許可する）だけで守られた
バージョンの URL から、本番の D1 を読み書きする管理画面に入れてしまう。

1. Workers & Pages → `canshi-admin` → Access で **Protect this Worker behind Access** を選び、
   **Previews only** にして、管理者だけを許可するポリシーを付ける（2026-11-08 に設定済み）。ダッシュボードで選べるポリシーが
   合わないときは、作られた Access アプリケーションを Zero Trust で開き、「初回の公開手順」の 1. で作った
   管理者だけを Include するポリシーに付け替える。メインアプリの利用者全員を許可するポリシーは付けない。
2. Workers & Pages → `canshi-admin` → Settings → Build で、GitHub の `cateiru/canshi` をつなぐ
   （2026-11-08 に設定済み）。つないだあとの値は、Cloudflare CLI（`cf`）の
   `cf builds workers get <Worker のタグ>` で確かめ、`cf builds workers update <Worker のタグ> --body '<JSON>'` で
   `production_settings`・`previews_base_config` をまとめて変えられる（Worker のタグは
   `cf workers scripts search --name canshi-admin` の `id`）。
   - プレビューのビルドの設定は、ブランチの最初のビルドのときに `previews_base_config` からブランチごとの
     トリガーにコピーされる。あとから `previews_base_config` を変えても既存のブランチには効かないため、
     `--patch-existing-previews true` を付けて既存のプレビューにも当てる（付けずに変えると、既存のブランチは
     古い設定のままビルドされる）。やり直すときは `cf builds create <トリガーの UUID>` でビルドする
   - Production branch：`main`
   - Root directory：`packages/admin`
   - Build variables：`SKIP_DEPENDENCY_INSTALL` を `true`（依存は次のビルドコマンドで入れる）
   - Build command：`pnpm install --frozen-lockfile`（ワークスペース全体の依存が入る）
   - Deploy command：`pnpm run deploy`（`wrangler deploy`）
   - Non-production branch deploy command：`pnpm run preview`（`wrangler preview --ignore-base-config`）
     （Worker Previews への切り替えを求められたら切り替える。**切り替えは元に戻せない**）。
     どちらも `packages/admin/package.json` の scripts で、フラグはリポジトリで管理する。
     画面（React の SPA）の `vite build` も、この scripts の中で `wrangler deploy`・`wrangler preview` の前に
     実行する（ビルドしたものを `wrangler.jsonc` の `assets` で静的アセットとしてアップロードする）ため、
     ビルドコマンドに足す必要はない
     `run` を省くと `pnpm deploy` が pnpm 組み込みのコマンドとして扱われて失敗するため、必ず付ける
   - Build watch paths の Include：`packages/admin/*`・`packages/shared/*`・`src/db/schema/*`・
     `src/db/conditionalInsert.ts`・`src/domain/auth/deviceName.ts`・
     `src/domain/mcp/clientApp.ts`・`src/domain/mcp/labels.ts`・
     `src/presentation/mcp/clientIcons.ts`・`pnpm-lock.yaml`・`pnpm-workspace.yaml`。
     `packages/shared/*` はメインアプリと共通のパッケージ（デザイントークンなど）、`src/db/schema/*`・
     `src/db/conditionalInsert.ts`・`src/domain/auth/deviceName.ts`・`src/domain/mcp/clientApp.ts`・
     `src/domain/mcp/labels.ts`・`src/presentation/mcp/clientIcons.ts` は
     管理画面が import するメインアプリのファイル。ルートの `package.json` は PR ごとにバージョンを上げるため含めない
   - ダッシュボードの Previews Base には本番の設定をインポートしない（「プレビュー（Worker Previews）」節と同じ理由）
3. この変更を `main` にマージし、`canshi-admin` のビルドが成功して本番にデプロイされたことを確かめる。
   最初のビルドのログで、依存が pnpm で入っていることも確かめる。
4. ログインしていないブラウザ（シークレットウィンドウなど）で次を開き、Access のログイン画面が出ることを
   確かめる。管理者ではないメインアプリの利用者のアカウントで認証し、拒否されることも確かめる。
   一覧が表示されたら、直ちに `wrangler.jsonc` の `preview_urls` を `false` に戻してデプロイする。
   - `https://admin.canshi.app/`
   - 管理画面を変えたブランチのプレビューの URL と、そのデプロイの URL（ビルドのログに出る）
5. 最初のプレビューのビルドのログで、`DB` が `canshi-preview-db`、`MEDIA_BUCKET` が
   `canshi-media-preview` を指していることを確かめる。

メインアプリ（`canshi`）の Workers Builds の Build watch paths の Exclude に `packages/admin/*` を
入れると、管理画面だけを変えた PR でメインアプリのビルドが走らなくなる（任意）。

#### 手動でデプロイするとき

Workers Builds を使わずにデプロイするときは、`main` のきれいな作業ツリーで
`pnpm --filter @canshi/admin run deploy` を実行する。`run` を省くと pnpm 組み込みの `pnpm deploy` として
扱われ、`ERR_PNPM_INVALID_DEPLOY_TARGET` で失敗する。

## LP

CANSHI の紹介ページ（LP）を、メインアプリ・管理画面とは別の Cloudflare Workers（`packages/lp/`、Worker 名
`canshi-lp`）として用意している。Astro で書き出した HTML を静的アセットとして配信するだけで、Worker のコードも
バインディング（D1・R2 など）も持たない。構成は [`packages/lp/README.md`](../packages/lp/README.md) を参照。

公開するホスト名は `about.canshi.app`（`packages/lp/wrangler.jsonc` の `routes` の `custom_domain`）。
Workers 全体の Access（All traffic）は新しい Worker のカスタムドメインにもかかるため、メインアプリと同じく
Worker 単位の Access を Previews only にして（`infra/access.tf` の `lp_preview`）、カスタムドメインを Access の
対象から外している（「Cloudflare Access 設定」節）。プレビュー・バージョンの URL（workers.dev）は、この Access で
CANSHI のアカウントのメンバーだけに見せる。

### 初回の設定手順

1. Workers & Pages → Create → Import a repository で、GitHub の `cateiru/canshi` から Worker `canshi-lp` を作る
   （管理画面の「管理画面の自動デプロイとプレビュー」節の 2. と同じく、作ったあとの値は Cloudflare CLI（`cf`）の
   `cf builds workers get <Worker のタグ>` で確かめられる）。
   - Production branch：`main`
   - Root directory：`packages/lp`
   - Build variables：`SKIP_DEPENDENCY_INSTALL` を `true`（依存は次のビルドコマンドで入れる）
   - Build command：`pnpm install --frozen-lockfile`（ワークスペース全体の依存が入る）
   - Deploy command：`pnpm run deploy`（`astro build && wrangler deploy`）
   - Non-production branch deploy command：`pnpm run preview`（`astro build && wrangler preview --ignore-base-config`）
     （Worker Previews への切り替えを求められたら切り替える。**切り替えは元に戻せない**）。
     どちらも `packages/lp/package.json` の scripts で、`astro build` もこの中で実行するため、ビルドコマンドに足す
     必要はない。`run` を省くと `pnpm deploy` が pnpm 組み込みのコマンドとして扱われて失敗するため、必ず付ける
   - Build watch paths の Include：`packages/lp/*`・`packages/shared/*`・`src/app/opengraph-image.png`・
     `src/app/opengraph-image.alt.txt`・`public/icons/*`・`public/images/help/*`・`pnpm-lock.yaml`・
     `pnpm-workspace.yaml`。`packages/shared/*` はデザイントークンと UI 部品、`src/app/opengraph-image.*`・
     `public/icons/*`・`public/images/help/*` は LP が取り込むメインアプリの OG 画像・アイコン・ヘルプの
     スクリーンショット。ルートの `package.json` は PR ごとにバージョンを上げるため含めない
   - ダッシュボードの Previews Base には本番の設定をインポートしない
2. 最初のビルドのログで、依存が pnpm で入り、`astro build` のあとにデプロイされたことを確かめる。
3. LP を変えたブランチのプレビューの URL（ビルドのログに出る）を開き、Access のログイン画面のあとに LP が
   表示されることを確かめる。

### 公開の手順

カスタムドメイン（`routes`）を足した変更を `main` にマージすると、Workers Builds の `wrangler deploy` で
`about.canshi.app` のカスタムドメイン（DNS レコードと証明書）が作られる。**1. と 2. は、そのマージの前に行う。**
先にマージしても、Worker 単位の Access がなければ Workers 全体の Access で守られたままになる（誰も開けないだけで、
公開前の中身が見えることはない）。

1. `about.canshi.app` の DNS レコードがまだないことを確かめる（あるとカスタムドメインを作れない）。
2. 「初回の設定手順」で Worker `canshi-lp` を作ったあとで、`infra/` で `tofu apply` し、LP の Worker 単位の Access
   （`canshi-lp (preview)`）とそのタグを作る（`infra/README.md`。Worker がないと plan が失敗する）。
   Workers & Pages → `canshi-lp` → Access で、対象がプレビューだけ（Previews only）になっていることを確かめる。
3. カスタムドメインを足した変更を `main` にマージし、`canshi-lp` のビルドが成功したことを確かめる。
4. ログインしていないブラウザ（シークレットウィンドウなど）で `https://about.canshi.app/` を開き、Access の画面を
   経ずに LP が表示されることを確かめる。存在しないパス（`/nope` など）が 404 のページを返すこと、
   `curl -sI https://about.canshi.app/` で Content-Security-Policy などのヘッダーが付いていることも確かめる。
5. ログインしていないブラウザで LP を変えたブランチのプレビューの URL を開き、Access のログイン画面が出ることを
   確かめる。
6. （任意）[Google Search Console](https://search.google.com/search-console) に `https://about.canshi.app/` を登録し、
   `https://about.canshi.app/sitemap.xml` を送信する。所有権の確認に HTML ファイルを使うときは、そのファイルを
   `packages/lp/public/` に置いてデプロイする。

メインアプリ（`canshi`）の Workers Builds の Build watch paths の Exclude に `packages/lp/*` を入れると、
LP だけを変えた PR でメインアプリのビルドが走らなくなる（任意）。

### アクセス解析

LP だけで Cloudflare Web Analytics を使う。ビーコンは、トークンを渡してビルドしたときだけ HTML に埋め込まれる
（仕組みは [`packages/lp/README.md`](../packages/lp/README.md) の「アクセス解析」）。トークンがなくてもビルドと
デプロイは成功し、解析だけが動かない。

1. `infra/` で `tofu apply` し、LP の Web Analytics のサイト（`infra/web-analytics.tf`）を作る。
2. `tofu output -raw lp_web_analytics_token` でトークンを出す。LP の HTML に出る値なので、秘密ではない。
3. Workers & Pages → `canshi-lp` → Settings → Build の「Build variables and secrets」に、`WEB_ANALYTICS_TOKEN` として
   入れる。プレビューのビルドにも渡るが、`pnpm run preview` が外すため、プレビューには埋め込まれない。
4. LP をデプロイし直す（`main` のビルドをダッシュボードで再実行するか、LP を変えた PR をマージする）。
5. 広告ブロッカーのないブラウザで `https://about.canshi.app/` を開き、開発者ツールで
   `https://cloudflareinsights.com/cdn-cgi/rum` への送信が成功し、コンソールに CSP のエラーが出ないことを確かめる。
   `https://canshi.app/` では送信がないことも確かめる。
6. しばらくたってから、ダッシュボードの Web Analytics で `about.canshi.app` のアクセスが記録されていることを確かめる。

ゾーン `canshi.app` の Web Analytics（自動の差し込み）は無効のままにする。有効にするとメインアプリにもビーコンが入り、
プライバシーポリシーと食い違う。

### 手動でデプロイするとき

Workers Builds を使わずにデプロイするときは、`main` のきれいな作業ツリーで
`pnpm --filter @canshi/lp run deploy` を実行する。環境変数 `WEB_ANALYTICS_TOKEN` にトークン（「アクセス解析」節）を
入れておかないと、アクセス解析のない LP になる。

## 画像処理（canshi-image）

写真のサムネイルなどは、別の Worker（`packages/image/`、Worker 名 `canshi-image`）が Go のコンテナ
（[Cloudflare Containers](https://developers.cloudflare.com/containers/)）で作る。D1・R2 には触らず、URL も持たない。
動き・エラー・上限は [`packages/image/README.md`](../packages/image/README.md) を参照。

メインアプリが Service Binding で呼ぶ。まだない Worker を `services` に書くと `canshi` のデプロイが失敗するため、
**`services` を足す変更をマージする前に、`canshi-image` をデプロイしておく**。Containers は Workers の Paid プランで使える。

費用は、コンテナが動いている時間（`basic`：メモリ 1GiB・1/4 vCPU・ディスク 4GB）でかかる。最後の画像から 2 分ほどで止まる。

### 初回の設定手順

1. `main` のきれいな作業ツリーで `pnpm --filter @canshi/image run deploy` を実行し、`canshi-image` をデプロイする
   （`run` を省くと pnpm 組み込みの `pnpm deploy` として扱われ失敗する）。イメージを手元でビルドするため、Docker と
   buildx が要る（Arch Linux では `docker-buildx`）。
2. スマートフォンの写真で、起動の時間と処理の時間を測る（`packages/image/README.md` の「本番で測る」）。
3. 数分待ち、ダッシュボードの Containers でコンテナが止まったことを確かめる。
4. 以後の変更を自動でデプロイするため、Workers & Pages → `canshi-image` → Settings → Build で GitHub の
   `cateiru/canshi` をつなぐ。
   - Production branch：`main`
   - Root directory：`packages/image`
   - Build variables：`SKIP_DEPENDENCY_INSTALL` を `true`
   - Build command：`pnpm install --frozen-lockfile`
   - Deploy command：`pnpm run deploy`（既定の `wrangler versions upload` は、コンテナのイメージを変えない）
   - Non-production branch builds：無効にする（Durable Object を持つ Worker には、プレビューの URL が作られないため）
   - Build watch paths の Include：`packages/image/*`・`pnpm-lock.yaml`・`pnpm-workspace.yaml`
5. 最初のビルドのログで、イメージのビルドと push が終わっていることを確かめる。

2026-12-27 に 1.〜5. を終えた（2. は写真に似せて作った画像で測り、スマートフォンの写真ではまだ測っていない）。4. は
Cloudflare CLI（`cf builds workers create`）でつないだ。プレビューを無効にしても
プレビュー用の設定が必須のため、Deploy command を何もしないものにしてある。Workers Builds でも Dockerfile をビルドでき、
デプロイまで 1 分半ほどで終わる。Docker が動いておらず失敗するという報告
（[cloudflare/developer-platform#137](https://github.com/cloudflare/developer-platform/issues/137)）があるため、ビルドが
失敗するようになったら、まずログでこれを確かめる。その間は `packages/image` を変えるたびに 1. を手で実行する。

### デプロイした後の動き

動いているコンテナは、デプロイしただけでは入れ替わらない。次の画像を渡す前に Durable Object がイメージを比べ、違っていれば
入れ替える。処理中の画像がある間は待つ。前の版に戻すときも、ダッシュボードで前の版をデプロイすれば、次の画像から戻る。

### サムネイルを作る流れと、作れなかったとき

写真は元のファイルだけを先に保存して応答し、サムネイルはその後で作る。作り終えるまでは、サムネイルの URL で元の写真（動画は
切り出した場面）を返す。`canshi-image` が止まっていても、写真の登録と表示は続けられる。

- 応答の後に作れなかったものは、15 分ごとの定期実行（`src/worker.ts` の `scheduled`）で作り直す。状態は
  `media_assets.thumbnail_attempts` に持つ（[`src/db/README.md`](../src/db/README.md) の「画像・動画」）
- 混んでいる・止まっているときは、失敗に数えず待つ。5 回失敗したものと、壊れているなど何度送っても処理できないものは諦め、
  元の写真を表示し続ける
- 理由は Workers Logs に残る（文言は「サムネイルを作れない画像でした」「サムネイルの作成に失敗しました」
  「画像処理の Worker が使えないため、後で作ります」）。`canshi-image` を直した後に、諦めたものをもう一度作るときは、本番の
  D1 で次を実行する。次の定期実行から順に作る

  ```sql
  UPDATE media_assets SET thumbnail_attempts = 0 WHERE thumbnail_attempts = 5;
  ```

- プレビューも本番の `canshi-image` を呼ぶ（画像を受け取って返すだけなので、データは混ざらない）。プレビューでは定期実行が
  動かないため、応答の後に作れなかったものは元の写真のまま残る
- ローカルの `pnpm dev` では `canshi-image` が動いていないため、いつも元の写真を表示する

## ログの転送（Mackerel）

Worker の構造化イベント（`event` を付けて console に出したもの。管理画面の操作の記録・メインアプリと画像処理のエラー）と、
失敗した実行の要約を、Tail Worker（`packages/log-forwarder/`、Worker 名 `canshi-log-forwarder`）で
[Mackerel](https://mackerel.io/) のログに送る。D1 に書かずに操作の記録などを残すために使う。console の出力を
丸ごとは送らない（利用者のデータが混ざりうるため）。送るもの・送り方・送れないことがある場合は
[`packages/log-forwarder/README.md`](../packages/log-forwarder/README.md) を参照。

送る元の Worker の wrangler の設定に `tail_consumers` で `canshi-log-forwarder` を指定した Worker だけが送る。今は
メインアプリ（`canshi`、`wrangler.toml`）・管理画面（`canshi-admin`、`packages/admin/wrangler.jsonc`）・画像処理
（`canshi-image`、`packages/image/wrangler.jsonc`）。
まだない Worker を `tail_consumers` に書くと送る元のデプロイが失敗するため、**`tail_consumers` を足す変更を
マージする前に、`canshi-log-forwarder` をデプロイしておく**。Tail Workers は Workers の Paid プランで使える。

### 初回の設定手順

1. Mackerel で **Write 権限**の API キーを作る（オーガニゼーションの設定の「API キー」）。
2. `main` のきれいな作業ツリーで `pnpm --filter @canshi/log-forwarder run deploy` を実行し、
   `canshi-log-forwarder` をデプロイする（`run` を省くと pnpm 組み込みの `pnpm deploy` として扱われ失敗する）。
3. 1. のキーをシークレットに設定する。

   ```sh
   pnpm --filter @canshi/log-forwarder exec wrangler secret put MACKEREL_API_KEY
   ```

4. 以後の変更を自動でデプロイするときは、管理画面と同じく Workers & Pages → `canshi-log-forwarder` →
   Settings → Build で GitHub の `cateiru/canshi` をつなぐ（任意。つながなければ、変更のたびに 2. を手で実行する）。
   - Production branch：`main`
   - Root directory：`packages/log-forwarder`
   - Build variables：`SKIP_DEPENDENCY_INSTALL` を `true`
   - Build command：`pnpm install --frozen-lockfile`
   - Deploy command：`pnpm run deploy`
   - Non-production branch builds：無効にする（HTTP の URL を持たず、プレビューを作っても確かめられないため）
   - Build watch paths の Include：`packages/log-forwarder/*`・`pnpm-lock.yaml`・`pnpm-workspace.yaml`
5. 送る元の Worker の `tail_consumers` に `canshi-log-forwarder` を足してデプロイし、Mackerel の
   ログの画面（サービスは `canshi` / 送る元の Worker 名。構造化イベントの多くは INFO なので、レベルの絞り込みで
   INFO も選ぶ）にログが届くことを確かめる。届かないときは `canshi-log-forwarder` の Workers Logs に、
   送れなかった理由（キーの未設定・Mackerel の応答）が残る。

### メインアプリのエラーのログ

メインアプリ（`canshi`）から送るのは、次の 2 つ。リクエストごとのアクセスログや、プレビューのログは送らない
（`tail_consumers` は `[previews]` に引き継がれない）。

| ログ | 内容 | 出す場所 |
| --- | --- | --- |
| `event` が `app.error` | 捕まえたエラー。決まった文言（`message`）と例外の名前（`errorName`） | `logError`・`logWarning`（`src/shared/logError.ts`） |
| 本文が「Worker の実行が失敗しました」 | 失敗した実行（5xx の応答・捕まえられなかった例外・CPU 時間の超過など）の要約 | `canshi-log-forwarder` |

例外のメッセージ・スタックと、記録・ユーザーの ID などの詳細は Mackerel に送らず、Workers Logs だけに残す。D1 のエラーの
SQL のパラメーターなど、利用者のデータが混ざりうるため。プライバシーポリシー（`src/presentation/legal/privacy.tsx`）でも、
Mackerel に保存する個人情報は管理画面の操作の記録だけとしている。送る項目を増やすときは、ポリシーと食い違わないかを確かめる。

調べ方：

1. Mackerel のログの画面でサービス `canshi` / `canshi` を選び、`event`・`message` などで絞り込む。
2. ログの属性の `cloudflare.ray_id` で、`canshi` の Workers Logs から同じリクエストのログを探し、例外のメッセージなどを見る。
   定期実行・Workflow のログには Ray ID がないため、時刻と文言で探す。

### 画像処理のエラーのログ

画像処理（`canshi-image`）から送るのは、次の 2 つ。Mackerel のサービスは `canshi` / `canshi-image`。

| ログ | 内容 | 出す場所 |
| --- | --- | --- |
| `event` が `image.error` | 決まった文言（`message`）と、応答のステータス（`status`）・エラーの種類（`code`）。混んでいて断ったときは WARN、ほかは ERROR | `packages/image/src/logError.ts` |
| 本文が「Worker の実行が失敗しました」 | 5xx の応答・捕まえられなかった例外などの要約 | `canshi-log-forwarder` |

- 1 回の失敗で、要約は 2 件届く。受け付ける Worker と Durable Object が、別々の実行として記録されるため。呼んだ側の
  `canshi` からも `app.error` が届く
- 混んでいて断ったとき（503 の `busy`）も、要約は ERROR で届く。メインアプリが後で作り直すため、続かなければ対応は要らない
- 壊れている・大きすぎるなど、画像のせいで処理できないもの（4xx）は送らない。サムネイルの分は、`canshi` の `app.error`
  （WARN の「サムネイルを作れない画像でした」）でわかる
- コンテナの Go のサーバーのログと、例外のメッセージは送らない。Workers Logs（`canshi-image`）で、時刻から探す

## 監視・運用（TODO）

- エラーの通知（Mackerel のログの監視など）
- D1・R2 の利用量・コストの監視
- バックアップ方針（D1・R2）

## 備考

本ファイルは実装の進行に合わせて更新する。各 TODO は該当する実装 PR（`docs/plans/`）に着手する前に内容を確定させること。
