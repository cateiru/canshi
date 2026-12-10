# Cloudflare Access（Zero Trust）。考え方は docs/deploy.md の「Cloudflare Access 設定」節・「管理画面」節を参照。
#
# - メインアプリの本番ドメインは Access で守らない。ログインは Auth0 に移した（#646）。以前のログインの
#   SaaS OIDC アプリ（app_login）とそのポリシー（app_users）は、切り替えを確かめたあとに削除する
# - 管理画面はアプリの中で認証しないため、本番ドメインもプレビューも Access で管理者だけに絞る
# - プレビューの URL は、開発用のログインで誰としてでもログインできるため Access で守る

# --- ポリシー ---

# メインアプリにログインできる人
resource "cloudflare_zero_trust_access_policy" "app_users" {
  account_id       = var.account_id
  name             = "canshi-access-policy"
  decision         = "allow"
  session_duration = "730h"
  # 中身のない RDP の接続の規則が付いている（ダッシュボードで作ったときのもの）。差分が出ないよう揃える
  connection_rules = {
    rdp = {}
  }
  include = [
    for email in var.app_user_emails : { email = { email = email } }
  ]
}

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
# アプリケーションを作り直すと ID・AUD（Application Audience Tag）が変わる。SaaS OIDC アプリでは
# Client ID・Client secret も変わってログインできなくなり、管理画面の 2 つの AUD は監査ログの
# ACCESS_AUD（docs/deploy.md の「管理画面の監査ログ」節）に入れているため、作り直さないようにする

# 以前のメインアプリのログイン（SaaS の OIDC）。Auth0 に移したあとは使っていない（#646）。Client ID・Client secret・
# discovery URL は、以前の Worker のシークレット（ACCESS_CLIENT_ID など）に設定していた。
# Redirect URL には、本番のホスト名と、プレビューの URL を登録する（プレビューでは開発用のログインを使うが、
# 今の登録を変えないよう残している）
resource "cloudflare_zero_trust_access_application" "app_login" {
  account_id                = var.account_id
  name                      = var.app_worker_name
  type                      = "saas"
  logo_url                  = local.logo_url
  app_launcher_visible      = true
  auto_redirect_to_identity = false
  session_duration          = "24h"
  tags                      = [var.access_tag]
  allowed_idps = [
    var.one_time_pin_idp_id,
    var.passkeys_idp_id,
  ]
  policies = [
    { id = cloudflare_zero_trust_access_policy.app_users.id, precedence = 1 },
  ]

  saas_app = {
    auth_type = "oidc"
    redirect_uris = concat(
      ["https://*${local.app_worker.subdomain.preview_url_suffix}/login/callback"],
      [for hostname in distinct(concat(var.previous_app_hostnames, [local.app_hostname])) : "https://${hostname}/login/callback"],
    )
    grant_types           = ["authorization_code"]
    scopes                = ["openid", "email"]
    app_launcher_url      = "https://${local.app_hostname}/"
    access_token_lifetime = "5m"
  }

  lifecycle {
    prevent_destroy = true
  }
}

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
