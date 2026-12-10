# 認証は環境変数で渡す（README.md の「認証」）。`auth0 login` で Auth0 CLI にログインして AUTH0_CLI_LOGIN=true にするか、
# Management API のトークンを AUTH0_API_TOKEN に入れる
provider "auth0" {
  domain = var.auth0_domain
}

locals {
  app_origin = "https://${var.app_hostname}"

  # 認証のメールの差出人。Cloudflare Email Service で送信ドメインにした var.email_domain のアドレスにする
  email_from_address = "noreply@${var.email_domain}"
  email_from         = "CANSHI <${local.email_from_address}>"

  # ログイン画面・メールに出すアイコン（メインアプリの PWA のアイコン）
  logo_url = "${local.app_origin}/icons/icon-192.png"
}
