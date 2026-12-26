# Auth0 の構成（OpenTofu）

CANSHI のログインに使う Auth0 のテナント（`cateiru.jp.auth0.com`）の設定を [OpenTofu](https://opentofu.org/) で管理する。
ログインの仕組みは [`docs/deploy.md`](../../docs/deploy.md) の「ログイン（Auth0）」節を参照。

Cloudflare の構成（[`infra/`](../README.md)）とは別のルートモジュールで、state も別にしている。認証に使う資格情報が
違い（Cloudflare の API トークンと Auth0 の Management API）、片方の plan のためにもう片方の資格情報を用意しなくて
済むようにするため。plan・apply は手元で行い、CI（`.github/workflows/opentofu.yml`）では書式と構文だけを確かめる。

## 管理するもの・しないもの

| 対象 | 扱い | ファイル |
| --- | --- | --- |
| テナントの表示名・ロゴ・言語 | 管理する（書いた項目だけ。ほかは Auth0 の既定値のまま） | `tenant.tf` |
| ログイン画面の流れ（New Universal Login・Identifier First） | 管理する | `tenant.tf` |
| ログイン画面の見た目（テーマ。色・角丸・文字の大きさ・ロゴ） | 管理する（「ログイン画面の見た目」） | `branding.tf` |
| ログイン画面の文言 | 管理しない（Auth0 の既定の日本語のまま。「ログイン画面の見た目」） | - |
| ブランディングの設定（Branding → Universal Login の色・ロゴ。`auth0_branding`） | 管理しない（テーマで同じ項目を決めるため。以前に入れた値（主の色 `#2e3142`・背景 `#ffffff`・ロゴ）が残っている） | - |
| アプリケーション `CANSHI`（本番）・`CANSHI (development)`（ローカル開発）と、トークンエンドポイントの認証方式 | 管理する（消せないようにしている） | `clients.tf` |
| アプリケーション `CANSHI` が Management API でできること（`read:users`・`delete:users`。アカウントの削除で使う） | 管理する | `clients.tf` |
| 接続（`email`。メールに届くコード）と、それを使えるアプリケーション | 管理する（接続は消せないようにしている） | `connections.tf` |
| メールの送信（Cloudflare Email Service の SMTP） | 管理する | `email.tf` |
| メールの文面 | 管理しない（Auth0 の既定の英語の文面のまま。「無料プランでできないこと」） | - |
| Client Secret | 管理しない（Auth0 が作る。取り込むと state に入る） | - |
| 攻撃の対策（ブルートフォースの対策・疑わしい IP の制限） | 管理しない（Auth0 の既定値で有効） | - |
| Auth0 が最初に作る Default App・ユーザー・ログ | 管理しない | - |

接続を使えるアプリケーションは、`CANSHI` と `CANSHI (development)` の 2 つだけにしている（Default App は外す）。

ログインの方法はメールに届くコードだけにしている（#646。理由は [`docs/deploy.md`](../../docs/deploy.md) の
「ログイン（Auth0）」節）。Auth0 CLI で作ったデータベースの接続（`Username-Password-Authentication`。パスワード・
パスキー）と Google の接続（`google-oauth2`）は、使ったユーザーがいないことを確かめて Auth0 CLI で削除した
（2026-12-10）。データベースの接続で使うメールアドレスの確認・パスワードの再設定の文面は Auth0 に残っているが、
使われないため管理しない。漏えいしたパスワードの検出も、Auth0 CLI で無効に戻した。

## ログイン画面の見た目

ログイン画面（Universal Login）の見た目は、テーマ（`branding.tf`）で CANSHI のデザインに合わせている（#799）。
テーマ（Management API の `/api/v2/branding/themes`）は無料プランでも使える（2025-02 の
[Auth0 Community での Auth0 の回答](https://community.auth0.com/t/terraform-getting-payment-required-for-auth0-branding/182598)）。
テーマはテナントで 1 つで、`CANSHI` と `CANSHI (development)` の両方のログイン画面に効く。

- 色は、CANSHI のライトテーマのデザイントークン（`packages/shared/src/styles/tokens.css`）と、CANSHI のログイン画面の
  面の色（`src/features/auth/presentation/LoginView.module.css` の `.welcome`）を 16 進数で書き写している
  （`branding.tf` の `canshi_colors`）。`color-mix` で作る色は、白の背景に混ぜた値にしている。書き写した値が
  トークンと合っていることは `src/styles/auth0BrandingTheme.test.ts` で確かめている。トークンを変えてこのテストが
  落ちたら、`branding.tf` を直して apply する
- ボタンは濃い地に白い文字、フォーカス・入力欄を選んだときの枠とリンクはオレンジ（`--color-accent-strong`）、
  角丸は 8px（`--radius-base`）、ログインの面は角丸 16px で影を付けない
- テーマはライト・ダークを切り替えられない。端末がダークテーマでも、ログイン画面はライトテーマの色で出る
- 文字は、CANSHI と同じく Web フォントを使わず、端末の文字で出す（テーマの `font_url` を指定しない）
- 文言（「ようこそ」など）は変えていない。Auth0 の既定の日本語（`tenant.tf` の `enabled_locales`）のまま

ページの HTML を書いて CSS も足せるページテンプレートは、テナントにカスタムドメインが要るため
使っていない（[Auth0 のドキュメント](https://auth0.com/docs/customize/login-pages/universal-login/customize-templates)）。
無料プランでもカスタムドメインは 1 つ使えるが、クレジットカードの確認が要り、ログインのドメイン（メインアプリの
`AUTH0_DOMAIN`）も変わる。

テーマを変えたら、apply のあとにログイン画面を開いて確かめる。`CANSHI (development)` のアプリケーションで開けば、
本番のアプリケーションを使わずに確かめられる（ローカル開発で Auth0 を使う手順は `docs/deploy.md` の「ログイン（Auth0）」）。

## 無料プランでできないこと

テナントは Auth0 の無料プラン（Free）で使う（#646 で決めた）。テナントを作ってしばらくは有料の機能を試せる
期間で、その間は設定できるが、期間が終わると効かなくなる。

- メールの文面の変更（[料金表](https://auth0.com/pricing)の「Email Workflow」）：無料プランの対象外で、
  ダッシュボードの表示でも試せる期間だけの機能だった（2026-12-10）。そのため文面は変えず、Auth0 の既定の英語の
  文面のままにしている（#646 で了承した）。試せる期間のあいだだけ日本語になるのを避けるため、Auth0 CLI で入れていた
  メールのコードの日本語の文面も、接続の設定から消して既定に戻した（2026-12-10）。ログインのコードのメールの本文は
  `Welcome to CANSHI! Your verification code is: <コード> ...` のような英語になる

自前の SMTP（Cloudflare Email Service）から送ることが無料プランでできるかは、料金表からは読み取れない。
期間が終わったら、テスト送信で確かめ直す（「メールの送信」節）。使えなくなっていたら、Action からメールを送る
Custom Email Provider（Cloudflare の REST API で送る）に切り替えることを考える。こちらは、ダッシュボードの表示では
無料プランでも使えそうだった（2026-12-10。確かではない）。

## 前提

### OpenTofu・プロバイダのバージョン

考え方は [`infra/README.md`](../README.md) の「前提」と同じ。OpenTofu は `1.13` 以降の 1.x を使い、プロバイダは
1 つのバージョンに固定して、自動では上げない。

Auth0 のプロバイダは `1.64.0`（2026-12-02 公開）に固定している。2026-12-05（UTC）の HashiCorp の GitHub リポジトリへの
サプライチェーン攻撃より前のもの。Auth0 のプロバイダは Okta（Auth0）が管理・リリースするもので、HashiCorp の発表では
この件の対象外だが、HashiCorp と OpenTofu のメンテナーの勧めに従い、Cloudflare のプロバイダと同じく新しいバージョンを
自動で取り込まない（[`infra/README.md`](../README.md) の「HashiCorp の件（HCSEC-2026-64）」節）。

- プロバイダは `.terraform.lock.hcl` のハッシュで照合する。`init` には必ず `-lockfile=readonly` を付ける。
  ロックファイルは消したり作り直したりしない
- `zh:` の 13 個は、GitHub の
  [auth0/terraform-provider-auth0 の v1.64.0](https://github.com/auth0/terraform-provider-auth0/releases/tag/v1.64.0)
  の `SHA256SUMS` と一致することを確かめた（2026-12-10）
- `h1:` の 13 個は、GitHub のリリースの 13 個の zip から計算した値（zip を置いたディレクトリを `-fs-mirror` に
  指定した `tofu providers lock`）と一致することを確かめた（2026-12-10）
- リリースの署名の鍵（キー ID `17E31F255FD70B72`）は、OpenTofu のレジストリと Terraform Registry とで同じ
- `SHA256SUMS` の署名（`terraform-provider-auth0_1.64.0_SHA256SUMS.sig`）は、この鍵
  （`Okta Inc. (Auth0 Terraform Provider Releases)`、フィンガープリント `4191 CA11 EF61 65B2 9C52 A553 17E3 1F25 5FD7 0B72`）の
  ものであることを確かめた（2026-12-12）。鍵は OpenTofu のレジストリに登録されているもの
  （[opentofu/registry の `keys/a/auth0`](https://github.com/opentofu/registry/tree/main/keys/a/auth0)）で、
  HashiCorp の鍵ではない
- Renovate はプロバイダとロックファイルを更新しない（`renovate.json` の `terraform`）

### 認証

Auth0 の Management API の資格情報は、設定ファイルに書かずに環境変数で渡す。次のどちらかを使う。

- Auth0 CLI（`auth0`）でテナントにログインし、`AUTH0_CLI_LOGIN=true` にする。Auth0 CLI が既定で要求する権限で、
  このディレクトリのリソースはすべて読み書きできる
- Auth0 のダッシュボード（Applications → APIs → Auth0 Management API → API Explorer）で作ったトークンを
  `AUTH0_API_TOKEN` に入れる。有効期限は短くする

### 変数

公開リポジトリに書かない値は、環境変数（`TF_VAR_<変数名>`）で渡す。`terraform.tfvars` に書く場合は、
`terraform.tfvars.example` を写して作る（Git の管理外）。同じ変数を両方に書くと `terraform.tfvars` の値が使われるため、
環境変数で渡す変数は `terraform.tfvars` に書かない（空の文字列も書かない）。

| 変数 | 内容 |
| --- | --- |
| `cloudflare_email_api_token` | 必須。メールの送信に使う Cloudflare の API トークン（「メールの送信」節） |

テナントのドメイン・メインアプリのホスト名・差出人のドメインは、今の CANSHI の値を `variables.tf` の既定値にしている。
メインアプリのホスト名を変えるときは、古いホスト名を `previous_app_hostnames` に入れて、移すあいだだけ
ログインの戻り先に残す（`docs/deploy.md` の「ホスト名を変えるときの手順」）。

## 使い方

```sh
cd infra/auth0
auth0 login
export AUTH0_CLI_LOGIN=true
export TF_VAR_cloudflare_email_api_token=...
tofu init -lockfile=readonly
tofu plan
tofu apply
```

### 初回の取り込み

Auth0 CLI で作った既存のリソースは、`imports.tf` の `import` ブロックで state に取り込む。先に「メールの送信」節の
1〜3 を済ませておく。

初回の plan は `Plan: 8 to import, 1 to add, 0 to change, 0 to destroy.` になる（2026-12-10 に確かめた）。
取り込み以外の差分は、メールの送信の設定（`auth0_email_provider.this`）の追加だけで、これ以外の差分が出たら
apply しない。

テーマ（`branding.tf`）を足したあとの最初の plan は `Plan: 1 to add, 0 to change, 0 to destroy.`
（`auth0_branding_theme.this` の追加）になる。state を失って取り込み直すときは、テーマも `import` ブロックで
取り込む（ID は `auth0 api get branding/themes/default` の `themeId`）。

テナント・アプリケーション・接続・接続を使えるアプリケーションには差分が出ない。接続は、更新すると `options` を
まるごと送り直すため、接続の設定を変えるときは差分をよく確かめる。

### state

state はこのディレクトリの `terraform.tfstate`（Git の管理外）に置く。`infra/` と同じく、リモートの backend は
使っていない。

- state には、2 つのアプリケーションの Client Secret と、メールの送信に使う Cloudflare の API トークンが平文で入る。
  コミット・共有しない。バックアップするときは暗号化して保存する

## メールの送信

Auth0 は、ログインのコードと、ログインを止めたときの知らせのメールを、
Cloudflare Email Service（Email Sending）の SMTP から `noreply@canshi.app` で送る。文面は Auth0 の既定（英語）。
差出人は、メールの送信の設定の `default_from_address` になる（接続には差出人を書いていない）。Auth0 の組み込みの
送信はテスト用（差出人は `no-reply@auth0user.net`・毎分 10 通まで・本番での利用は想定していない）のため使わない。

| 項目 | 値 |
| --- | --- |
| ホスト・ポート | `smtp.mx.cloudflare.net`・`465`（暗黙の TLS。Cloudflare はこのポートでしか受けない） |
| ユーザー名 | `api_token`（この文字列そのもの） |
| パスワード | Cloudflare の API トークン（変数 `cloudflare_email_api_token`） |

Auth0 は 465（暗黙の TLS）に対応している。Auth0 のドキュメントの
[SMTP の設定](https://auth0.com/docs/customize/email/smtp-email-providers/configure-custom-external-smtp-email-provider)は
587 を勧めつつ、プロバイダによっては 465 が要ると書いている。Cloudflare は 587 では接続を切る（25 は受信用）ため、465 を使う。

Auth0 が SMTP サーバーに求める条件は、Cloudflare の SMTP につないで（認証はせずに）満たしていることを確かめた（2026-12-10）。

| Auth0 の条件 | Cloudflare の SMTP |
| --- | --- |
| LOGIN で認証できる | `EHLO` の応答が `AUTH PLAIN LOGIN` |
| TLS 1.2 以上 | TLS 1.3 で接続し、TLS 1.2 だけに絞っても接続できる |
| 公的な CA の証明書 | `*.mx.cloudflare.net`（SSL.com の発行）で、検証に通る |
| Auth0 の IP アドレスから接続できる | 手元の回線からは接続できた（Auth0 からは未確認） |

```sh
openssl s_client -connect smtp.mx.cloudflare.net:465 -servername smtp.mx.cloudflare.net -crlf -brief
```

実際に送れるかは、設定したあとにテスト送信と実際のメールで確かめる（「設定の手順」の 5・6）。

送信の上限は Cloudflare のアカウントごとで、2026-12 時点で 1 日 200 通（Workers の Paid プランでは 1 か月 3,000 通まで
料金に含まれる）。この上限は、メインアプリが送るお知らせのメールと分け合う（[`docs/deploy.md`](../../docs/deploy.md) の
「お知らせのメール」節の「送信の上限」）。

### 設定の手順

1. `infra/` を apply して、送信ドメイン（`infra/email.tf`）を作る。`canshi.app` を送信ドメインにすると、
   Email Service が DNS レコード（`cf-bounce.canshi.app` の MX・SPF、`cf-bounce._domainkey.canshi.app` の DKIM、
   `_dmarc.canshi.app` の DMARC（`p=reject`））を作る
2. DNS レコードがそろったことを Cloudflare CLI（`cf`）で確かめる。送信ドメインの ID を `list` で調べ、`dns status` で
   足りないレコード（`missing`）が出たら、`dns fix` で作る

   ```sh
   cf email-sending subdomains list --zone canshi.app
   cf email-sending subdomains dns status <送信ドメインの ID> --zone canshi.app
   cf email-sending subdomains dns fix <送信ドメインの ID> --zone canshi.app
   ```

3. メールの送信に使う API トークンを作る。Cloudflare のダッシュボードの「Manage Account → Account API Tokens」で、
   権限を「Email Sending（Edit）」（アカウント）だけにする。この権限はアカウント単位で、同じアカウントで送信ドメインに
   したほかのドメインからも送れるため、ほかの用途と使い回さない
4. このディレクトリを apply する（変数 `cloudflare_email_api_token` に 3 のトークン）
5. Auth0 のダッシュボードの「Branding → Email Provider」の「Send Test Email」でテスト送信し、届いたメールの差出人が
   `noreply@canshi.app` で、メールのヘッダーで SPF・DKIM・DMARC が `pass` になっていることを確かめる
6. ローカル開発のアプリケーション（`CANSHI (development)`。`docs/deploy.md` の「ログイン（Auth0）」）で、自分のメール
   アドレスを使って、メールのコードでの新規登録とログインを通しで試す。届いたメールの差出人が
   `noreply@canshi.app` であることも確かめる。試したユーザーは Auth0 と CANSHI の両方から消す

トークンを入れ替えるときは、新しいトークンを作って apply し、テスト送信で確かめてから古いトークンを消す。

## 運用

### 管理をやめる・消すとき

アプリケーションと接続には `prevent_destroy` を付けている。接続を消すと、その接続のユーザーも Auth0 から消える。
アプリケーションを消すと Client ID・Client Secret が変わり、メインアプリのシークレットと合わなくなってログインできなくなる。

リソースのブロックごと消すと `prevent_destroy` も効かなくなり、apply で Auth0 のリソースが削除される。OpenTofu の
管理から外すだけなら、ブロックを消す代わりに `removed` ブロックを書く（[`infra/README.md`](../README.md) の
「管理をやめる・消すとき」）。

テナントの設定・ログイン画面の流れは、ブロックを消しても state から外れるだけで、Auth0 の設定は変わらない。

### バージョンを上げるとき

[`infra/README.md`](../README.md) の「バージョンを上げるとき」と同じ手順で行う。`zh:` は GitHub の
auth0/terraform-provider-auth0 のリリースの `SHA256SUMS` と照合する。
