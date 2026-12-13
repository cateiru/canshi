# Cloudflare Access（Zero Trust）。考え方は docs/deploy.md の「Cloudflare Access 設定」節・「管理画面」節を参照。
#
# - メインアプリの本番ドメインは Access で守らない。ログインは Auth0 で行う（#646）。以前のログインに使っていた
#   SaaS OIDC アプリとそのポリシー（canshi-access-policy）は、切り替えたあとに削除した
# - 管理画面はアプリの中で認証しないため、本番ドメインもプレビューも Access で管理者だけに絞る
# - プレビューの URL は、開発用のログインで誰としてでもログインできるため Access で守る
# - LP は誰でも見られるページなので、本番ドメインは Access で守らない。プレビューは公開前の中身のため守る

# --- ポリシー ---

# 管理画面のプレビュー・バージョンの URL を開ける人（管理者）。
# 名前はダッシュボードで Worker 単位の Access を有効にしたときに付いたもの
resource "cloudflare_zero_trust_access_policy" "admin_preview" {
  account_id = var.account_id
  name       = "Cloudflare Workers Preview URLs"
  decision   = "allow"
  include = [
    for email in var.admin_preview_emails : { email = { email = email } }
  ]
}

# --- アプリケーション ---
#
# アプリケーションを作り直すと ID・AUD（Application Audience Tag）が変わる。管理画面の 2 つの AUD は監査ログの
# ACCESS_AUD（docs/deploy.md の「管理画面の監査ログ」節）に入れているため、作り直さないようにする

# 管理画面の本番ドメイン。許可するのは共有のポリシー「Cloudflare account members」なので、
# Cloudflare のアカウントのメンバー（ほかのプロジェクトのために招いた人を含む）は全員開ける。
# ホスト名を移すあいだは、古いホスト名（previous_admin_hostnames）も同じアプリで守る
resource "cloudflare_zero_trust_access_application" "admin" {
  account_id                 = var.account_id
  name                       = "${var.admin_worker_name} (${local.admin_hostname})"
  type                       = "self_hosted"
  domain                     = local.admin_hostname
  logo_url                   = local.logo_url
  app_launcher_visible       = true
  auto_redirect_to_identity  = true
  session_duration           = "24h"
  enable_binding_cookie      = false
  http_only_cookie_attribute = false
  options_preflight_bypass   = false
  tags                       = [var.access_tag]
  allowed_idps               = [var.account_members_idp_id]
  destinations = [
    for hostname in distinct(concat([local.admin_hostname], var.previous_admin_hostnames)) : { type = "public", uri = hostname }
  ]
  policies = [
    { id = var.account_members_policy_id, precedence = 1 },
  ]

  lifecycle {
    prevent_destroy = true
  }
}

# メインアプリのプレビュー・バージョンの URL（Worker 単位の Access の Previews only）
resource "cloudflare_zero_trust_access_application" "app_preview" {
  account_id                  = var.account_id
  name                        = "${var.app_worker_name} (preview)"
  type                        = "self_hosted"
  logo_url                    = local.logo_url
  app_launcher_visible        = true
  auto_redirect_to_identity   = true
  session_duration            = "730h"
  enable_binding_cookie       = false
  http_only_cookie_attribute  = true
  allow_authenticate_via_warp = false
  options_preflight_bypass    = false
  tags                        = [var.access_tag]
  allowed_idps                = [var.account_members_idp_id]
  destinations = [
    { type = "preview_worker", worker_id = local.app_worker.id },
  ]
  policies = [
    { id = var.account_members_policy_id, precedence = 1 },
  ]

  lifecycle {
    prevent_destroy = true
  }
}

# 管理画面のプレビュー・バージョンの URL（Worker 単位の Access の Previews only）
resource "cloudflare_zero_trust_access_application" "admin_preview" {
  account_id                 = var.account_id
  name                       = "${var.admin_worker_name} (preview)"
  type                       = "self_hosted"
  logo_url                   = local.logo_url
  app_launcher_visible       = true
  auto_redirect_to_identity  = false
  session_duration           = "24h"
  enable_binding_cookie      = false
  http_only_cookie_attribute = true
  options_preflight_bypass   = false
  tags                       = [var.access_tag]
  destinations = [
    { type = "preview_worker", worker_id = local.admin_worker.id },
  ]
  policies = [
    { id = cloudflare_zero_trust_access_policy.admin_preview.id, precedence = 1 },
  ]

  lifecycle {
    prevent_destroy = true
  }
}

# LP のプレビュー・バージョンの URL（Worker 単位の Access の Previews only）。
# Workers 全体の Access（All traffic）は Worker のカスタムドメインにもかかるため、Worker 単位の Access で対象を
# プレビューだけにして、本番のカスタムドメイン（packages/lp/wrangler.jsonc の routes）を Access の対象から外す。
# LP の Worker（Workers Builds が作る）がないと plan が失敗するため、Worker を作ってから apply する
# （docs/deploy.md の「LP」節）。許可するのはメインアプリのプレビューと同じ共有のポリシー
resource "cloudflare_zero_trust_access_application" "lp_preview" {
  account_id                  = var.account_id
  name                        = "${var.lp_worker_name} (preview)"
  type                        = "self_hosted"
  logo_url                    = local.logo_url
  app_launcher_visible        = true
  auto_redirect_to_identity   = true
  session_duration            = "730h"
  enable_binding_cookie       = false
  http_only_cookie_attribute  = true
  allow_authenticate_via_warp = false
  options_preflight_bypass    = false
  tags                        = [var.access_tag]
  allowed_idps                = [var.account_members_idp_id]
  destinations = [
    { type = "preview_worker", worker_id = local.lp_worker.id },
  ]
  policies = [
    { id = var.account_members_policy_id, precedence = 1 },
  ]

  lifecycle {
    prevent_destroy = true
  }
}
