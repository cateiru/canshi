# Cloudflare の構成（OpenTofu）

CANSHI が使う Cloudflare のリソースのうち、Worker のデプロイ（wrangler・Workers Builds）の外で作ったものを
[OpenTofu](https://opentofu.org/) で管理する。デプロイの全体の流れは [`docs/deploy.md`](../docs/deploy.md) を参照。

plan・apply は手元で行う。Cloudflare の API トークンは GitHub に置かず、CI（`.github/workflows/opentofu.yml`）では
書式と構文だけを確かめる。

Terraform（HashiCorp）の CLI では使わない（`versions.tf` の `required_version` が OpenTofu のバージョンなので、
`terraform init` は失敗する）。ディレクトリ名とファイル名（`.tf`・`terraform.tfvars`・`.terraform.lock.hcl`）は、
OpenTofu でもそのまま読まれるため、Terraform のときの名前のままにしている。

## 管理するもの・しないもの

| 対象 | 扱い | ファイル |
| --- | --- | --- |
| D1（`canshi-db`・`canshi-preview-db`） | 管理する（削除できないようにしている） | `storage.tf` |
| R2（`canshi-media`・`canshi-media-preview`） | 管理する（削除できないようにしている） | `storage.tf` |
| Access のアプリケーション 4 つ（ログインの SaaS OIDC アプリ・管理画面・2 つのプレビュー） | 管理する（作り直せないようにしている） | `access.tf` |
| Access の再利用可能なポリシー 2 つ（`canshi-access-policy`・`Cloudflare Workers Preview URLs`） | 管理する | `access.tf` |
| Bot Fight Mode | 無効になっているかを確かめるだけ（有効なら警告） | `zone.tf` |
| ゾーン（`canshi.app`） | 名前で参照するだけ | `main.tf` |
| Worker（`canshi`・`canshi-admin`） | 名前で参照するだけ（プレビューの Worker の ID と workers.dev の URL を引く） | `main.tf` |
| 共有の IdP・ポリシー（`Cloudflare account members`） | ID で参照するだけ（ほかのプロジェクトと共有している） | `variables.tf` |
| Worker 本体・カスタムドメイン・その DNS レコード・バインディング・Cron・シークレット | 管理しない（wrangler の設定と Workers Builds が持つ。二重に管理すると衝突する） | - |
| Workers Builds の設定（ビルドコマンド・Build watch paths など） | 管理しない（プロバイダにリソースがない。Cloudflare CLI の `cf builds` で操作する） | - |
| Registrar・Zero Trust の組織・ゾーンの設定（既定値のまま） | 管理しない | - |

`canshi.app` の DNS レコードは、Worker のカスタムドメインが作った読み取り専用のものだけで、ほかにはない（2026-12 時点）。

## 前提

### OpenTofu のバージョン

OpenTofu は `1.13.10`（2026-11-24 公開）、Cloudflare のプロバイダは `5.29.0`（2026-11-11 公開）に固定している
（`versions.tf`）。2026-12-05（UTC）の [HashiCorp の GitHub リポジトリへのサプライチェーン攻撃](https://blog.flatt.tech/entry/hashicorp_repo_compromise)
のように、正しく署名された偽のリリースが出回ることがあるため、新しいバージョンを自動で取り込まない。
どちらもこの件より前に公開されたもの。

- OpenTofu は 1.13.10 をそのまま使い続ける。Arch Linux の `opentofu` パッケージで入れたときは、更新で上がらないよう
  `/etc/pacman.conf` の `IgnorePkg` に `opentofu` を足す。公式の zip を使うときは、CI と同じ SHA-256
  （`.github/workflows/opentofu.yml` の `TOFU_SHA256`）で照合する
- プロバイダは `.terraform.lock.hcl` のハッシュで照合する。`init` には必ず `-lockfile=readonly` を付け、
  ハッシュが合わないときに失敗させる。ロックファイルは消したり作り直したりしない
- Renovate は OpenTofu の設定を更新しない（`renovate.json` の `terraform`）

プロバイダは OpenTofu のレジストリ（`registry.opentofu.org/cloudflare/cloudflare`）から取得する。OpenTofu のレジストリは
Terraform Registry と同じ GitHub のリリースの zip を配っている。ロックファイルには `linux_amd64`・`linux_arm64`・
`darwin_amd64`・`darwin_arm64` のハッシュ（`h1:`）と、すべての配布物のハッシュ（`zh:`）が入っている。`zh:` は GitHub の
[cloudflare/terraform-provider-cloudflare の v5.29.0](https://github.com/cloudflare/terraform-provider-cloudflare/releases/tag/v5.29.0)
の `SHA256SUMS` と一致することを確かめた（2026-12-08）。4 つのプラットフォームの `zh:` は、OpenTofu のレジストリが返す
SHA-256 とも一致する（2026-12-10）。

### API トークン

Cloudflare の API トークンを環境変数 `CLOUDFLARE_API_TOKEN` で渡す。ダッシュボードの「My Profile → API Tokens」
（またはアカウントの「Account API Tokens」）で、次の権限だけを持つトークンを作る。

| 範囲 | 権限 |
| --- | --- |
| Account | Access: Apps and Policies（Edit） |
| Account | D1（Edit） |
| Account | Workers R2 Storage（Edit） |
| Account | Workers Scripts（Read） |
| Zone（`canshi.app` だけ） | Zone（Read） |
| Zone（`canshi.app` だけ） | Bot Management（Read） |

plan だけなら、Edit を Read にしたトークンでよい。トークンは使い終わったら消すか、短い有効期限を付ける。

### 変数

`terraform.tfvars.example` を `terraform.tfvars` に写して、公開リポジトリに書かない値を入れる
（`terraform.tfvars` は Git の管理外）。

| 変数 | 調べ方 |
| --- | --- |
| `account_id` | ダッシュボードの URL か、`cf auth whoami` の `accounts[].id` |
| `app_user_emails` | Zero Trust の Access controls → Policies → `canshi-access-policy` の Include |
| `admin_preview_emails` | 同じく `Cloudflare Workers Preview URLs` の Include |

ドメイン・Worker・D1・R2 の名前、共有の IdP・ポリシーの ID は、今の CANSHI の値を `variables.tf` の既定値にしている。
変えるときは `terraform.tfvars` で上書きする。

## 使い方

```sh
cd terraform
export CLOUDFLARE_API_TOKEN=...
tofu init -lockfile=readonly
tofu plan
tofu apply
```

Bot Fight Mode が有効になっていると、plan・apply で `bot_fight_mode_disabled` の警告が出る。
`docs/deploy.md` の「MCP サーバー」節の「トラブルシューティング」に従って無効にする。

### 初回の取り込み

既存のリソースは `imports.tf` の `import` ブロックで state に取り込む。初回の plan は次のとおりになる（2026-12-08 に確認）。

- 10 件の取り込み（`10 to import`）。追加・削除はない
- 2 件のポリシー（`app_users`・`admin_preview`）の更新（`2 to change`）。メールアドレスの変数に `sensitive` を
  付けているため、値に機密の印が付くだけで、中身は変わらない（plan に `The value is unchanged.` と出る）。
  apply すると同じ内容でポリシーを更新する

これ以外の差分が出たら apply しない。apply のあとにもう一度 plan して、`No changes.` になることを確かめる。

### state

state はこのディレクトリの `terraform.tfstate`（Git の管理外。OpenTofu も同じ名前を使う）に置く。運用者が 1 人で、
`imports.tf` を残しているため state を失っても取り込み直せるので、リモートの backend は使っていない。

- state・保存した plan（`-out`）・`tofu show -json` の出力には、`sensitive` の値（ポリシーのメールアドレス）も
  平文で入る。コミット・共有しない。バックアップするときは `terraform.tfvars` と一緒に暗号化して保存する
- plan の出力にはアカウント ID などが出る。PR やログに貼るのは件数の要約（`Plan: ...` の行）までにする

## 運用

### ドメイン（ホスト名）を変えるとき

ホスト名は `zone_name`（ゾーン）・`app_hostname`（メインアプリ）・`admin_hostname`（管理画面）で変えられる。
ただし Worker のカスタムドメインは wrangler の設定（`wrangler.toml`・`packages/admin/wrangler.jsonc` の `routes`）に
あるため、そちらも変える。順番は `docs/deploy.md` の「本番のドメイン」節の「ホスト名を変えるときの手順」に従い、
Access の設定は OpenTofu で行う。

1. `terraform.tfvars` で新しいホスト名を指定し、古いホスト名を `previous_app_hostnames`・`previous_admin_hostnames` に
   入れて apply する。ログインの Redirect URL に新旧の両方が入り、管理画面の Access のアプリケーションが新旧の
   両方のホスト名を守る（同じアプリケーションなので AUD は変わらず、監査ログの `ACCESS_AUD` はそのままでよい）
2. wrangler の設定の `routes` を変える PR をマージし、カスタムドメインが付け替わったことを確かめる
3. `docs/deploy.md` の手順の動作確認を行い、`previous_*` を空に戻して apply する

ゾーンごと変えるときは、先に新しいドメインを Cloudflare Registrar で取得する（ゾーンは OpenTofu では作らない）。

### 管理をやめる・消すとき

D1・R2・Access のアプリケーションには `prevent_destroy` を付けている。ただし、リソースのブロックごと消すと
`prevent_destroy` も効かなくなり、apply で Cloudflare のリソースが削除される。OpenTofu の管理から外すだけなら、
ブロックを消す代わりに `removed` ブロックを書く。

```hcl
removed {
  from = cloudflare_r2_bucket.preview_media

  lifecycle {
    destroy = false
  }
}
```

### 別の環境に作るとき

このディレクトリは今の CANSHI のアカウントを前提にしている。別のアカウントに一から作るときは、`imports.tf` を消し、
`variables.tf` の既定値（共有の IdP・ポリシーの ID など）を `terraform.tfvars` で上書きする。Worker は OpenTofu では
作らないため、先に wrangler でデプロイしておく（Access のアプリケーションがプレビューの Worker を参照する）。
作った D1 の ID は wrangler の設定に書く。

### バージョンを上げるとき

自動では上げない。上げるときは次を行い、PR で差分を確かめてからマージする。

1. 上げる先のバージョンの公開日と、公式の発表（OpenTofu・プロバイダの GitHub のリリースとセキュリティアドバイザリ）を
   確かめる。HashiCorp の件は、公式の発表
   （[HCSEC-2026-64](https://discuss.hashicorp.com/t/hcsec-2026-64-security-update-regarding-hashicorp-ci-systems/78844)）で
   調査と鍵の入れ替えが終わったことを確かめるまで、2026-12-05 より後に公開されたプロバイダは使わない
2. プロバイダは `versions.tf` の `version` を変え、`.terraform.lock.hcl` を消さずに次で更新する。増えた `zh:` が
   GitHub のリリースの `SHA256SUMS` と一致することを確かめる

   ```sh
   tofu init -upgrade
   tofu providers lock -platform=linux_amd64 -platform=linux_arm64 -platform=darwin_amd64 -platform=darwin_arm64
   ```

3. OpenTofu は `versions.tf` の `required_version` と、`.github/workflows/opentofu.yml` の `TOFU_VERSION`・
   `TOFU_SHA256` を変える。SHA-256 は `tofu_<バージョン>_SHA256SUMS` の値を使い、その署名（`.gpgsig`）を OpenTofu の鍵
   （<https://get.opentofu.org/opentofu.asc>、フィンガープリント `E3E6 E43D 84CB 852E ADB0 051D 0C0A F313 E5FD 9F80`）で
   確かめる。手元の OpenTofu も同じバージョンにする
4. CI のアクション（`actions/checkout`）はコミットの SHA で固定している。Renovate が SHA を上げる PR を作っても
   自動ではマージされないので、中身を確かめてからマージする
5. plan して、意図しない差分が出ないことを確かめる
