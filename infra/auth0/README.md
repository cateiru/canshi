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
| アプリケーション `CANSHI`（本番）・`CANSHI (development)`（ローカル開発）と、トークンエンドポイントの認証方式 | 管理する（消せないようにしている） | `clients.tf` |
| 接続 3 つ（`Username-Password-Authentication`・`google-oauth2`・`email`）と、それを使えるアプリケーション | 管理する（接続は消せないようにしている） | `connections.tf` |
| メールの送信（Cloudflare Email Service の SMTP）とメールの文面 | 管理する | `email.tf`・`templates/` |
| Client Secret | 管理しない（Auth0 が作る。取り込むと state に入る） | - |
| 攻撃の対策（ブルートフォースの対策・疑わしい IP の制限） | 管理しない（Auth0 の既定値で有効） | - |
| Auth0 が最初に作る Default App・ユーザー・ログ | 管理しない | - |

接続を使えるアプリケーションは、`CANSHI` と `CANSHI (development)` の 2 つだけにしている（Default App は外す）。
Google の接続だけは、本番用の OAuth クライアントを設定するまで `CANSHI (development)` だけで使う
（「Google の本番用のクライアント」節）。

## 無料プランでできないこと

テナントは Auth0 の無料プラン（Free）で使う（#646 で決めた）。2026-12 時点の
[料金表](https://auth0.com/pricing)では、次の機能は無料プランの対象外になっている。テナントを作ってしばらくは
有料の機能を試せる期間で、その間は設定できるが、期間が終わると効かなくなる。

- メールの文面の変更（料金表の「Email Workflow」）：期間が終わると、`templates/` の日本語の文面とメールのコードの
  文面は使われず、Auth0 の既定の英語の文面になる見込み。そのあとの apply で文面の更新が拒否されたら、
  文面のリソース（`auth0_email_template`）は `removed` ブロックで管理から外す
- 漏えいしたパスワードの検出（「Basic Breached Password Detection」。Professional から）：OpenTofu では管理しない。
  Auth0 CLI で有効にしてあるが、期間が終わると効かなくなる見込み

自前の SMTP（Cloudflare Email Service）から送ることが無料プランでできるかは、料金表からは読み取れない。
期間が終わったら、テスト送信で確かめ直す（「メールの送信」節）。

## 前提

### OpenTofu・プロバイダのバージョン

考え方は [`infra/README.md`](../README.md) の「前提」と同じ。OpenTofu は `1.13` 以降の 1.x を使い、プロバイダは
1 つのバージョンに固定して、自動では上げない。

Auth0 のプロバイダは `1.64.0`（2026-12-02 公開）に固定している。2026-12-05（UTC）の HashiCorp の GitHub リポジトリへの
サプライチェーン攻撃より前のもの。Auth0 のプロバイダは HashiCorp のリポジトリではないが、Cloudflare のプロバイダと
同じく、新しいバージョンを自動で取り込まない。

- プロバイダは `.terraform.lock.hcl` のハッシュで照合する。`init` には必ず `-lockfile=readonly` を付ける。
  ロックファイルは消したり作り直したりしない
- `zh:` の 13 個は、GitHub の
  [auth0/terraform-provider-auth0 の v1.64.0](https://github.com/auth0/terraform-provider-auth0/releases/tag/v1.64.0)
  の `SHA256SUMS` と一致することを確かめた（2026-12-10）
- `h1:` の 13 個は、GitHub のリリースの 13 個の zip から計算した値（zip を置いたディレクトリを `-fs-mirror` に
  指定した `tofu providers lock`）と一致することを確かめた（2026-12-10）
- リリースの署名の鍵（キー ID `17E31F255FD70B72`）は、OpenTofu のレジストリと Terraform Registry とで同じ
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
| `google_client_id` | Google の本番用の OAuth クライアントの ID。未設定なら Auth0 の開発用のキーになり、本番のアプリケーションでは Google でログインできない（「Google の本番用のクライアント」節） |
| `google_client_secret` | 同じく OAuth クライアントのシークレット。書き込み専用で、state には残らない |
| `google_client_secret_version` | `google_client_secret` を Auth0 に送り直すときに 1 つ上げる（既定は `1`） |

テナントのドメイン・メインアプリのホスト名・差出人のドメインは、今の CANSHI の値を `variables.tf` の既定値にしている。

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

初回の plan は `Plan: 14 to import, 2 to add, 5 to change, 0 to destroy.` になる（`google_client_id` が未設定の
とき。2026-12-10 に確かめた）。取り込み以外の差分は次のとおりで、これ以外の差分が出たら apply しない。

- 追加：メールの送信の設定（`auth0_email_provider.this`）と、ログインを止めたときの知らせの文面
  （`auth0_email_template.blocked_account`。今まで作っていなかったため、取り込めずに新しく作る）
- 変更：メールのコードの接続の差出人（`root@auth0.com` から `noreply@canshi.app` へ）と、メールアドレスの確認・
  パスワードの再設定の文面の差出人
- 変更：データベースの接続から Default App を外し、Google の接続から Default App と `CANSHI` を外す

データベースの接続・アプリケーションには差分が出ない。とくにデータベースの接続は、更新すると `options` を
まるごと送り直すため、パスワードの規則（最小 15 文字など）を変えるときは差分をよく確かめる。

### state

state はこのディレクトリの `terraform.tfstate`（Git の管理外）に置く。`infra/` と同じく、リモートの backend は
使っていない。

- state には、2 つのアプリケーションの Client Secret と、メールの送信に使う Cloudflare の API トークンが平文で入る。
  コミット・共有しない。バックアップするときは暗号化して保存する
- Google の OAuth クライアントのシークレットは書き込み専用の項目で渡すため、state には入らない

## メールの送信

Auth0 は、メールアドレスの確認・パスワードの再設定・ログインのコード・ログインを止めたときの知らせのメールを、
Cloudflare Email Service（Email Sending）の SMTP から `noreply@canshi.app` で送る。Auth0 の組み込みの送信は
テスト用（英語の文面・差出人は `no-reply@auth0user.net`・毎分 10 通まで）で、日本語の文面も使われない。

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
料金に含まれる）。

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
   アドレスを使って、メールアドレスとパスワードでの新規登録と確認のメール、パスワードの再設定、メールのコードでの
   ログインを通しで試す。文面が日本語になっていることも確かめる。試したユーザーは Auth0 と CANSHI の両方から消す

トークンを入れ替えるときは、新しいトークンを作って apply し、テスト送信で確かめてから古いトークンを消す。

## Google の本番用のクライアント

Google の接続は、`google_client_id` を設定するまでは Auth0 の開発用のキーを使い、ログイン画面に「開発キー」の
警告が出る。開発用のキーは本番では使わないため、それまでは `CANSHI (development)` だけで使い、本番のログイン画面には
Google のボタンが出ない。メインアプリのログイン画面は Google でログインできると案内しているため、Auth0 への
切り替え（#646）の前に設定する。

1. Google Cloud のコンソールで OAuth の同意画面を設定し、OAuth クライアント（種類は「ウェブ アプリケーション」）を作る。
   承認済みのリダイレクト URI は `https://cateiru.jp.auth0.com/login/callback`
2. `google_client_id` にクライアント ID を、`TF_VAR_google_client_secret` にシークレットを入れて apply する。
   Google の接続を `CANSHI` でも使うようになる
3. Google でログインできること、ログイン画面に警告が出ないことを確かめる

シークレットを入れ替えるときは、新しいシークレットを `TF_VAR_google_client_secret` に入れ、
`google_client_secret_version` を 1 つ上げて apply する（書き込み専用の値は、この番号が変わったときだけ送られる）。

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
