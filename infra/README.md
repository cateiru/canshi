# Cloudflare の構成（OpenTofu）

CANSHI が使う Cloudflare のリソースのうち、Worker のデプロイ（wrangler・Workers Builds）の外で作ったものを
[OpenTofu](https://opentofu.org/) で管理する。デプロイの全体の流れは [`docs/deploy.md`](../docs/deploy.md) を参照。

plan・apply は手元で行う。Cloudflare の API トークンは GitHub に置かず、CI（`.github/workflows/opentofu.yml`）では
書式と構文だけを確かめる。

ログインに使う Auth0 の設定は、別のルートモジュールの [`auth0/`](auth0/README.md) で管理する。

Terraform（HashiCorp）の CLI では使わない（ロックファイルには OpenTofu のレジストリのプロバイダしか記録していないため、
`terraform init -lockfile=readonly` は失敗する）。ファイル名（`.tf`・`terraform.tfvars`・`.terraform.lock.hcl`）は
Terraform と同じだが、OpenTofu もこの名前で読む。

## 管理するもの・しないもの

| 対象 | 扱い | ファイル |
| --- | --- | --- |
| D1（`canshi-db`・`canshi-preview-db`） | 管理する（削除できないようにしている） | `storage.tf` |
| R2（`canshi-media`・`canshi-media-preview`） | 管理する（削除できないようにしている） | `storage.tf` |
| Access のアプリケーション 4 つ（管理画面・3 つのプレビュー（メインアプリ・管理画面・LP）） | 管理する（作り直せないようにしている） | `access.tf` |
| Access の再利用可能なポリシー 1 つ（`Cloudflare Workers Preview URLs`） | 管理する | `access.tf` |
| D1・R2・Access のアプリケーションのタグ（Resource Tagging） | 付ける（Access のポリシー・Email Service の送信ドメイン・Web Analytics のサイトは対象外。「タグ」節） | `tags.tf` |
| Email Service の送信ドメイン（`canshi.app`。Auth0 の認証のメールと、メインアプリのお知らせのメールを送る） | 管理する | `email.tf` |
| Web Analytics のサイト（LP の `about.canshi.app`） | 管理する | `web-analytics.tf` |
| ゾーン `canshi.app` の Web Analytics（自動の差し込み） | 管理しない（ダッシュボードで無効にしたまま使わない。有効にするとメインアプリにもビーコンが入る） | - |
| Bot Fight Mode | 無効になっているかを確かめるだけ（有効なら警告） | `zone.tf` |
| ゾーンの設定（Always Use HTTPS） | 管理する | `zone.tf` |
| ゾーン（`canshi.app`） | 名前で参照するだけ | `main.tf` |
| Worker（`canshi`・`canshi-admin`・`canshi-lp`） | 名前で参照するだけ（プレビューの Worker の ID と workers.dev の URL を引く。ない Worker があると plan が失敗する） | `main.tf` |
| 共有の IdP・ポリシー（`Cloudflare account members`） | ID で参照するだけ（ほかのプロジェクトと共有している） | `variables.tf` |
| Worker 本体・カスタムドメイン・その DNS レコード・バインディング・Cron・シークレット | 管理しない（wrangler の設定と Workers Builds が持つ。二重に管理すると衝突する） | - |
| 送信ドメインの DNS レコード（MX・SPF・DKIM・DMARC） | 管理しない（Email Service が作って持つ。`auth0/README.md` の「メールの送信」） | - |
| メールの送信に使う API トークン | 管理しない（ダッシュボードで作る。`auth0/README.md` の「メールの送信」） | - |
| Workers Builds の設定（ビルドコマンド・Build watch paths など） | 管理しない（プロバイダにリソースがない。Cloudflare CLI の `cf builds` で操作する） | - |
| Registrar・Zero Trust の組織・ゾーンの設定（Always Use HTTPS を除き、既定値のまま） | 管理しない | - |

`canshi.app` の DNS レコードは、Worker のカスタムドメインが作ったものと、Email Service が送信ドメインのために
作ったもので、どれも手では作っていない（2026-12 時点）。

## 前提

### OpenTofu のバージョン

OpenTofu は `1.13` 以降の 1.x を使う（`versions.tf` の `required_version`）。OpenTofu は 2026-12-05（UTC）の
[HashiCorp の GitHub リポジトリへのサプライチェーン攻撃](https://blog.flatt.tech/entry/hashicorp_repo_compromise)の
影響を受けていないため、1 つのバージョンには固定せず、手元ではパッケージマネージャーの更新に任せてよい
（Arch Linux なら `extra` の `opentofu`）。CI は決めたバージョン（`.github/workflows/opentofu.yml` の `TOFU_VERSION`）を
SHA-256 で照合して使う。

Cloudflare のプロバイダは `5.29.0`（2026-11-11 公開。この件より前）に固定し、新しいバージョンを自動で取り込まない。
HashiCorp と OpenTofu のメンテナーが、HashiCorp の調査が終わるまではプロバイダを自動で上げないよう勧めているため。
この件の経緯と、CANSHI に対応が要るかを調べた結果は「HashiCorp の件（HCSEC-2026-64）」節を参照。

- プロバイダは `.terraform.lock.hcl` のハッシュで照合する。`init` には必ず `-lockfile=readonly` を付け、
  ハッシュが合わないときに失敗させる。ロックファイルは消したり作り直したりしない
- Renovate はプロバイダとロックファイルを更新しない（`renovate.json` の `terraform`）

プロバイダは OpenTofu のレジストリ（`registry.opentofu.org/cloudflare/cloudflare`）から取得する。OpenTofu のレジストリは
Terraform Registry と同じ GitHub のリリースの zip を配っている。ロックファイルには、8 つのプラットフォーム
（`linux`・`darwin`・`freebsd`・`windows` × `amd64`・`arm64`）のハッシュ（`h1:`）と、すべての配布物のハッシュ（`zh:`）が
入っている。`h1:` は OpenTofu のレジストリが返す値で、`init` のときに自動的に足される。

- `zh:` は GitHub の
  [cloudflare/terraform-provider-cloudflare の v5.29.0](https://github.com/cloudflare/terraform-provider-cloudflare/releases/tag/v5.29.0)
  の `SHA256SUMS` と一致することを確かめた（2026-12-08）。OpenTofu のレジストリが返す SHA-256 とも一致する（2026-12-10）
- `h1:` は、GitHub のリリースの 8 つの zip の中身から計算した値と一致することを確かめた（2026-12-10）
- `SHA256SUMS` の署名（`terraform-provider-cloudflare_5.29.0_SHA256SUMS.sig`）は、Cloudflare の鍵
  （`Cloudflare Terraform Provider Maintainers`、フィンガープリント `5251 A497 8B9A 4CD4 0C86 5BC3 C760 0160 9EE3 B136`）の
  ものであることを確かめた（2026-12-12）。鍵は OpenTofu のレジストリに登録されているもの
  （[opentofu/registry の `keys/c/cloudflare`](https://github.com/opentofu/registry/tree/main/keys/c/cloudflare)）で、
  HashiCorp の鍵ではない

### API トークン

Cloudflare の API トークンを環境変数 `CLOUDFLARE_API_TOKEN` で渡す。ダッシュボードの「My Profile → API Tokens」
（またはアカウントの「Account API Tokens」）で、次の権限だけを持つトークンを作る。

| 範囲 | 権限 |
| --- | --- |
| Account | Access: Apps and Policies（Edit） |
| Account | D1（Edit） |
| Account | Workers R2 Storage（Edit） |
| Account | Workers Scripts（Read） |
| Account | Tag Write |
| Account | Email Sending（Edit） |
| Account | Account Settings（Edit。Web Analytics のサイト） |
| Zone（`canshi.app` だけ） | Zone（Read） |
| Zone（`canshi.app` だけ） | Bot Management（Read） |
| Zone（`canshi.app` だけ） | Zone Settings（Edit。Always Use HTTPS） |

plan だけなら、Edit を Read に、Tag Write を Tag Read にしたトークンでよい（タグの API は apply のときにしか呼ばない）。
トークンは使い終わったら消すか、短い有効期限を付ける。

### curl

タグは curl で API を呼んで付ける（「タグ」節）。`--fail-with-body` を使うため、curl 7.76 以降を使う。

### 変数

`terraform.tfvars.example` を `terraform.tfvars` に写して、公開リポジトリに書かない値を入れる
（`terraform.tfvars` は Git の管理外）。

| 変数 | 調べ方 |
| --- | --- |
| `account_id` | ダッシュボードの URL か、`cf auth whoami` の `accounts[].id` |
| `admin_preview_emails` | Zero Trust の Access controls → Policies → `Cloudflare Workers Preview URLs` の Include |

ドメイン・Worker・D1・R2 の名前、共有の IdP・ポリシーの ID は、今の CANSHI の値を `variables.tf` の既定値にしている。
変えるときは `terraform.tfvars` で上書きする。

## 使い方

```sh
cd infra
export CLOUDFLARE_API_TOKEN=...
tofu init -lockfile=readonly
tofu plan
tofu apply
```

Bot Fight Mode が有効になっていると、plan・apply で `bot_fight_mode_disabled` の警告が出る。
`docs/deploy.md` の「MCP サーバー」節の「トラブルシューティング」に従って無効にする。

### 初回の取り込み

既存のリソースは `imports.tf` の `import` ブロックで state に取り込む。初回の plan は
`Plan: 10 to import, 0 to add, 0 to change, 0 to destroy.` になる。apply しても Cloudflare 側は何も変わらず、
state に取り込むだけになる。これ以外の差分が出たら apply しない。

2026-12-10 に OpenTofu 1.13.10 で取り込んだ（`Apply complete! Resources: 10 imported, 0 added, 0 changed, 0 destroyed.`）。

`email.tf`（送信ドメイン）を足したあとの最初の plan は `Plan: 1 to add, 0 to change, 0 to destroy.` になる。apply の
あとの DNS レコードの確かめ方は `auth0/README.md` の「メールの送信」節を参照。

送信ドメインを作るときは `preview_enabled = false` が反映されない。2026-12-10 に作ったとき、state には `false` と
記録されたが、Cloudflare 側は `true` だった（Cloudflare のプロバイダ 5.29.0）。もう一度 plan すると
`preview_enabled = true -> false` の `Plan: 0 to add, 1 to change, 0 to destroy.` が出て、apply すると `false` に
なった。作り直したときは、2 回目の apply まで済ませ、`cf email-sending subdomains list --zone canshi.app` の
`preview_enabled` が `false` であることを確かめる。

`web-analytics.tf`（LP の Web Analytics のサイト）を足したあとの最初の plan も `Plan: 1 to add, 0 to change, 0 to destroy.` に
なる。apply のあとは `docs/deploy.md` の「LP」節の「アクセス解析」の続きを行う。

変更のないときの plan は `No changes.` ではなく `Plan: 0 to add, 0 to change, 0 to destroy.` になる。Bot Fight Mode を
確かめる `check` ブロックのデータソースが、毎回「apply のときに読む」（`will be read during apply`）と表示されるため。
リソースの差分がこのデータソースだけなら、変更はない。

### state

state はこのディレクトリの `terraform.tfstate`（Git の管理外。OpenTofu も同じ名前を使う）に置く。運用者が 1 人で、
`imports.tf` を残しているため state を失っても取り込み直せるので、リモートの backend は使っていない。

- state・保存した plan（`-out`）・`tofu show -json` の出力には、`sensitive` の値（ポリシーのメールアドレス）も
  平文で入る。コミット・共有しない。バックアップするときは `terraform.tfvars` と一緒に暗号化して保存する
- plan の出力にはアカウント ID などが出る。PR やログに貼るのは件数の要約（`Plan: ...` の行）までにする

## 運用

### タグ

OpenTofu で管理しているリソースのうち、Cloudflare の
[Resource Tagging](https://developers.cloudflare.com/resource-tagging/)（2026-12 時点で公開ベータ）に対応しているもの
（D1・R2・Access のアプリケーション）に、次のタグを付けている（`tags.tf`）。Access の再利用可能なポリシー・
Email Service の送信ドメイン（`email.tf`）・Web Analytics のサイト（`web-analytics.tf`）は、Resource Tagging の
対象外のため付けていない（2026-12-28 の
[対応するリソースの種類](https://developers.cloudflare.com/resource-tagging/reference/resource-types/)の一覧にない）。
送信ドメインの DNS レコードは `dns_record` として付けられるが、Email Service が持つもので OpenTofu では管理しないため
付けていない。

| キー | 値 |
| --- | --- |
| `managed-by` | `opentofu` |
| `service` | `canshi` |
| `environment` | Worker Previews 用の D1・R2 と、プレビューの URL を守る Access のアプリケーションは `preview`、ほかは `production` |

キーには空白を使えないため、`managed by` ではなく `managed-by` にしている。Access のアプリケーションの `tags`
（変数 `access_tag` の `canshi`）は、Access のタグという別の機能で、これとは関係がない。

プロバイダにタグのリソースがないため、`terraform_data` を作るときに `local-exec` で API
（`PUT /accounts/{account_id}/tags`）を curl で呼んでいる。そのため、ほかのリソースとは扱いが違う。

- タグ・対象を変えると、その `terraform_data` が作り直しになり、apply でタグを丸ごと置き換える。ダッシュボードで
  足したタグも消えるため、タグを足すときも `tags.tf` に書く
- ダッシュボードや API でタグを変えても、plan では差分にならず、apply でも戻らない
- PUT が失敗すると、その `terraform_data` が tainted になり、次の apply で付け直す
- 対象から外しても（`tagged_resources` から消しても）、Cloudflare のタグは残る（「管理をやめる・消すとき」）

`tags.tf` を足したときの最初の plan は `Plan: 8 to add, 0 to change, 0 to destroy.`（そのときの `terraform_data` の 8 つ）だった。
apply のあとは、Tag Read の権限のあるトークンで、`managed-by=opentofu` の付いたリソースの一覧を確かめる。
`tags.tf` の `tagged_resources` のリソース（今は 8 つ）が、それぞれのタグで出ればよい。

```sh
printf 'Authorization: Bearer %s\n' "$CLOUDFLARE_API_TOKEN" |
  curl -sS -H @- "https://api.cloudflare.com/client/v4/accounts/<アカウント ID>/tags/resources?tag=managed-by=opentofu"
```

1 つずつ確かめるときは `cf tags account-resources get --resource-type d1_database --resource-id <D1 の ID>` を使う
（R2 の `resource-id` はバケットの名前、Access のアプリケーションはその ID）。ずれていたら、そのリソースの
`terraform_data` を作り直して付け直す（`resource_tags` のキーは `tags.tf` の `tagged_resources` のもの）。

```sh
tofu apply -replace='terraform_data.resource_tags["d1_main"]'
```

### ドメイン（ホスト名）を変えるとき

ホスト名は `zone_name`（ゾーン）・`app_hostname`（メインアプリ）・`admin_hostname`（管理画面）で変えられる。
ただし Worker のカスタムドメインは wrangler の設定（`wrangler.toml`・`packages/admin/wrangler.jsonc` の `routes`）に
あるため、そちらも変える。順番は `docs/deploy.md` の「本番のドメイン」節の「ホスト名を変えるときの手順」に従い、
Access の設定は OpenTofu で行う。

1. `terraform.tfvars` で新しいホスト名を指定し、古い管理画面のホスト名を `previous_admin_hostnames` に入れて apply する。
   管理画面の Access のアプリケーションが新旧の両方のホスト名を守る（同じアプリケーションなので AUD は変わらず、
   監査ログの `ACCESS_AUD` はそのままでよい）。ログインの戻り先は `infra/auth0` の `app_hostname`・
   `previous_app_hostnames` で変える（`docs/deploy.md` の手順）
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

そのリソースを `tags.tf` の `tagged_resources` からも消す。Cloudflare のタグ（`managed-by=opentofu` など）は残るため、
手で外す（Tag Write の権限が要る）。

リソースのブロックごと消して Cloudflare のリソースを削除したときも、タグは残る（2026-12 に Access のアプリケーションで
確かめた。削除したあとも、タグの付いたリソースの一覧に出続けた）。apply のあとに一覧（「タグ」節）を確かめ、同じように外す。

```sh
cf tags account-resources delete --resource-type r2_bucket --resource-id canshi-media-preview --force
```

`--force` を付けないと「リソースを完全に削除する」かを聞かれ、対話のない環境では中止される。送るのはタグの API
（`DELETE /accounts/<アカウント ID>/tags`）だけで、リソースそのものは消えない（`--dry-run` で確かめられる）。

### 別の環境に作るとき

このディレクトリは今の CANSHI のアカウントを前提にしている。別のアカウントに一から作るときは、`imports.tf` を消し、
`variables.tf` の既定値（共有の IdP・ポリシーの ID など）を `terraform.tfvars` で上書きする。Worker は OpenTofu では
作らないため、先に wrangler でデプロイしておく（Access のアプリケーションがプレビューの Worker を参照する）。
作った D1 の ID は wrangler の設定に書く。

### バージョンを上げるとき

自動では上げない。上げるときは次を行い、PR で差分を確かめてからマージする。

1. プロバイダは、上げる先のバージョンの公開日と、公式の発表（プロバイダの GitHub のリリース、HashiCorp の
   [HCSEC-2026-64](https://discuss.hashicorp.com/t/hcsec-2026-64-security-update-regarding-hashicorp-ci-systems/78844)、
   OpenTofu の[声明](https://opentofu.org/blog/supply-chain-26-12-05/)）を確かめる。HashiCorp の件の調査が終わったことを
   確かめるまで、2026-12-05（UTC）以降に公開されたものは使わない（「HashiCorp の件（HCSEC-2026-64）」節の「見直すとき」）
2. プロバイダは `versions.tf` の `version` を変え、`.terraform.lock.hcl` を消さずに次で更新する。増えた `zh:` が
   GitHub のリリースの `SHA256SUMS` と一致し、その署名（`_SHA256SUMS.sig`）がプロバイダの開発元の鍵のものであることを
   確かめる。鍵は OpenTofu のレジストリ（[opentofu/registry の `keys/`](https://github.com/opentofu/registry/tree/main/keys)）に
   登録されているものを使う（Cloudflare の鍵は「前提」節、Auth0 の鍵は `auth0/README.md`）

   ```sh
   tofu init -upgrade
   gpg --import provider.asc
   gpg --verify terraform-provider-cloudflare_<バージョン>_SHA256SUMS.sig terraform-provider-cloudflare_<バージョン>_SHA256SUMS
   ```

3. CI の OpenTofu は、`.github/workflows/opentofu.yml` の `TOFU_VERSION`・`TOFU_SHA256` を変える。SHA-256 は
   `tofu_<バージョン>_SHA256SUMS` の `linux_amd64.zip` の値を使い、その署名（`.gpgsig`）を OpenTofu の鍵
   （<https://get.opentofu.org/opentofu.asc>、フィンガープリント `E3E6 E43D 84CB 852E ADB0 051D 0C0A F313 E5FD 9F80`）で
   確かめる。2.x に上げるときは `versions.tf` の `required_version` も変える
4. CI のアクション（`actions/checkout`・`opentofu/setup-opentofu`）はコミットの SHA で固定している。Renovate が SHA を上げる PR を作っても
   自動ではマージされないので、中身を確かめてからマージする
5. plan して、意図しない差分が出ないことを確かめる

## HashiCorp の件（HCSEC-2026-64）

プロバイダのバージョンを固定しているのはこの件のため。HashiCorp の CI に不正なアクセスがあった件で、CANSHI に
対応が要るかを調べた（2026-12-12 時点）。

### 経緯

HashiCorp の発表（[HCSEC-2026-64](https://discuss.hashicorp.com/t/hcsec-2026-64-security-update-regarding-hashicorp-ci-systems/78844)）による。

| 日付（UTC） | 内容 |
| --- | --- |
| 2026-12-05 | HashiCorp が CI での不正な活動を見つけた |
| 2026-12-07 | 公表。公開済みのリリースが改ざんされた証拠はないが、調査の間は、ログで IoC（調査で見つかった IP アドレス・ドメイン）に関わる活動がないかを確かめる・ロックファイルで固定する・公式の配布元から取得する・自動で上げない、の 4 つを勧めた |
| 2026-12-08 | リリースの署名鍵（Signore1）が流出した証拠はなく、12-04〜12-08 に不正な署名もなかった。ただし調査全体は終わっていない |
| 2026-12-09 | HCP Terraform（以前の Terraform Cloud）への不正なアクセスを見つけ、HCP Terraform を止めた。HashiCorp が管理するプロバイダは改ざんされていないことを確かめた。HashiCorp が管理・リリースしないパートナー・コミュニティのプロバイダは、HashiCorp の CI と署名に関わらないため対象外 |
| 2026-12-11 | HCP Terraform の一部の顧客に影響があり、直接知らせた。HCP Terraform は止まったままで、調査は続いている |

OpenTofu のメンテナーも[声明](https://opentofu.org/blog/supply-chain-26-12-05/)を出している（2026-12-09）。
OpenTofu のレジストリは HashiCorp のレジストリを使っておらず、レジストリのプロバイダは改ざんされていない。
`hashicorp`・`opentofu` の名前空間のプロバイダ・モジュールに、この件より後のリリースがないことを確かめたうえで、
更新を止めている。HashiCorp と同じ 4 つの対策を勧め、HashiCorp の調査が終わったら続報を出すとしている。

### CANSHI への影響

影響はなく、新たに要る対応もない（2026-12-12 時点）。HashiCorp が対象としたものは、どれも使っていない。

| HashiCorp が対象としたもの | CANSHI |
| --- | --- |
| HCP Terraform | 使っていない。state は手元に置き、リモートの backend を使わない（「state」節）。Cloudflare の API トークンと Auth0 の資格情報も HashiCorp のサービスに置いていない |
| Terraform の CLI などの HashiCorp の製品 | 使っていない（OpenTofu を使う） |
| HashiCorp が管理するプロバイダ（`hashicorp/*`） | 使っていない。ロックファイルにあるのは `cloudflare/cloudflare` と `auth0/auth0` だけ（`terraform_data` は OpenTofu の組み込みで、プロバイダを取得しない） |
| HashiCorp の GitHub Actions（`hashicorp/setup-terraform` など） | 使っていない |

使っている 2 つのプロバイダは、Cloudflare と Okta（Auth0）が管理・リリースするパートナーのプロバイダで、
HashiCorp の発表では対象外。リリースの `SHA256SUMS` はそれぞれの開発元の鍵で署名されていて、ロックファイルの
`zh:` と一致することを確かめた（2026-12-12。鍵は「前提」節と `auth0/README.md`）。

勧められた 4 つの対策は、この件を受けてプロバイダを固定したときから行っている。

| 勧められた対策 | CANSHI |
| --- | --- |
| ロックファイルで固定する | `.terraform.lock.hcl` をコミットし、`init` は `-lockfile=readonly` で行う |
| 公式の配布元から取得する | OpenTofu のレジストリ（`registry.opentofu.org`）から取得する |
| 自動で上げない | プロバイダは 1 つのバージョンに固定し、Renovate でも更新しない（`renovate.json` の `terraform`） |
| ログで IoC に関わる活動を確かめる | 行っていない。HCP Terraform を使っておらず、CANSHI の資格情報が HashiCorp から漏れる経路がないため。念のため確かめるときは、Cloudflare の監査ログ（Audit Logs）と Auth0 のログ（Monitoring → Logs）で、HCSEC-2026-64 に載っている IP アドレスからのアクセスがないかを見る |

### 見直すとき

HashiCorp が調査の完了を発表したら（HCSEC-2026-64 の更新・OpenTofu のブログの続報）、「バージョンを上げるとき」の
1 の「2026-12-05（UTC）以降に公開されたものは使わない」をやめ、Renovate でプロバイダを更新しないままにするかを
見直す。それまでは、上げる必要が出ても、この件より前に公開されたバージョンの中から選ぶ。たとえば Cloudflare の
プロバイダの `5.30.0` は、`SHA256SUMS` の署名の日時が 2026-12-05 03:21（UTC）で、この件の当日のため使わない。
