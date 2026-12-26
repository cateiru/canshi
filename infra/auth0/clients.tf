# アプリケーション（OIDC のクライアント）。メインアプリのシークレット AUTH0_CLIENT_ID・AUTH0_CLIENT_SECRET は
# 本番のアプリケーションのもの（docs/deploy.md の「ログイン（Auth0）」）。
# 消すと Client ID・Client Secret が変わり、ログインできなくなるため、消せないようにしている。

# 本番（https://canshi.app）
resource "auth0_client" "app" {
  name        = "CANSHI"
  description = "CANSHI（${local.app_origin}）のログイン"
  app_type    = "regular_web"
  logo_uri    = local.logo_url

  is_first_party  = true
  oidc_conformant = true

  # ログインは認可コードフローだけを使う（src/features/auth/infrastructure/oidc.ts）。client_credentials は、アカウントの
  # 削除で Auth0 のユーザーを消すときに、Management API のトークンを受け取るため（下の auth0_client_grant）。
  # 本番のアプリケーションには localhost を登録しない
  grant_types         = ["authorization_code", "client_credentials"]
  callbacks           = [for origin in local.app_origins : "${origin}/login/callback"]
  allowed_logout_urls = [for origin in local.app_origins : "${origin}/login"]
  initiate_login_uri  = "${local.app_origin}/login"

  organization_usage = "deny"

  # ID トークンはログインのときに検証するだけで保存しない
  jwt_configuration {
    alg                 = "RS256"
    lifetime_in_seconds = 300
  }

  lifecycle {
    prevent_destroy = true
  }
}

resource "auth0_client_credentials" "app" {
  client_id = auth0_client.app.id

  # メインアプリはトークンエンドポイントで Client Secret を本文で送る
  authentication_method = "client_secret_post"

  lifecycle {
    prevent_destroy = true
  }
}

# アカウントの削除（src/features/auth/infrastructure/auth0Users.ts）で、本人の Auth0 のユーザーを探して消すための権限。
# ほかの権限（ユーザーの作成・変更、アプリケーションの設定など）は与えない。本番のアプリケーションにだけ付ける
resource "auth0_client_grant" "app_management_api" {
  client_id = auth0_client.app.id
  audience  = "https://${var.auth0_domain}/api/v2/"
  scopes    = ["read:users", "delete:users"]
}

# ローカル開発（next dev）でログインを確かめるためのもの（docs/deploy.md の「ログイン（Auth0）」）
resource "auth0_client" "app_development" {
  name        = "CANSHI (development)"
  description = "CANSHI のローカル開発（next dev）でのログインの確認用"
  app_type    = "regular_web"
  logo_uri    = local.logo_url

  is_first_party  = true
  oidc_conformant = true

  grant_types         = ["authorization_code"]
  callbacks           = ["${var.development_origin}/login/callback"]
  allowed_logout_urls = ["${var.development_origin}/login"]

  organization_usage = "deny"

  jwt_configuration {
    alg                 = "RS256"
    lifetime_in_seconds = 300
  }

  lifecycle {
    prevent_destroy = true
  }
}

resource "auth0_client_credentials" "app_development" {
  client_id             = auth0_client.app_development.id
  authentication_method = "client_secret_post"

  lifecycle {
    prevent_destroy = true
  }
}
