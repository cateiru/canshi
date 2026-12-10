# 認証のメール（ログインのコード・ログインを止めたときの知らせ）は、Auth0 が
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

# メールの文面。Auth0 の既定（英語）の代わりに使う。本文は templates/ の HTML。ログインのコードの文面は
# 接続の設定（connections.tf）に書く

# 何度も失敗したログインを止めたときの知らせ（ブルートフォースの対策の user_notification）
resource "auth0_email_template" "blocked_account" {
  template = "blocked_account"
  enabled  = true
  from     = local.email_from
  subject  = "CANSHI へのログインを止めました"
  syntax   = "liquid"
  body     = file("${path.module}/templates/blocked_account.html")

  depends_on = [auth0_email_provider.this]
}
