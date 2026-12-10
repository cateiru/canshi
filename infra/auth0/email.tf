# 認証のメール（ログインのコード・ログインを止めたときの知らせ）は、Auth0 が
# Cloudflare Email Service の SMTP から送る。送信ドメインは ../email.tf で作る（README.md の「メールの送信」）。
# 文面は Auth0 の既定（英語）のまま変えない（#646。無料プランでは変えられないため）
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
