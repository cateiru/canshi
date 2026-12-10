# 認証のメール（メールアドレスの確認・パスワードの再設定・ログインのコードなど）は、Auth0 が
# Cloudflare Email Service の SMTP から送る。送信ドメインは ../email.tf で作る（README.md の「メールの送信」）
resource "auth0_email_provider" "this" {
  name                 = "smtp"
  enabled              = true
  default_from_address = local.email_from_address

  # Cloudflare は 465（暗黙の TLS）でしか受けない（Auth0 も 465 に対応している）。ユーザー名は "api_token" という文字列そのもの
  credentials {
    smtp_host = "smtp.mx.cloudflare.net"
    smtp_port = 465
    smtp_user = "api_token"
    smtp_pass = var.cloudflare_email_api_token
  }
}

# メールの文面。Auth0 の既定（英語）の代わりに使う。本文は templates/ の HTML

# 新規登録のあとのメールアドレスの確認。確認が済むまでメインアプリにはログインできない（ID トークンの email_verified）
resource "auth0_email_template" "verify_email" {
  template                = "verify_email"
  enabled                 = true
  from                    = local.email_from
  subject                 = "CANSHI のメールアドレスの確認"
  syntax                  = "liquid"
  body                    = file("${path.module}/templates/verify_email.html")
  url_lifetime_in_seconds = 432000 # 5 日

  depends_on = [auth0_email_provider.this]
}

# パスワードの再設定
resource "auth0_email_template" "reset_email" {
  template                = "reset_email"
  enabled                 = true
  from                    = local.email_from
  subject                 = "CANSHI のパスワードの再設定"
  syntax                  = "liquid"
  body                    = file("${path.module}/templates/reset_email.html")
  url_lifetime_in_seconds = 86400 # 24 時間

  depends_on = [auth0_email_provider.this]
}

# パスワードを何度も間違えてログインを止めたときの知らせ（ブルートフォースの対策の user_notification）
resource "auth0_email_template" "blocked_account" {
  template = "blocked_account"
  enabled  = true
  from     = local.email_from
  subject  = "CANSHI へのログインを止めました"
  syntax   = "liquid"
  body     = file("${path.module}/templates/blocked_account.html")

  depends_on = [auth0_email_provider.this]
}
