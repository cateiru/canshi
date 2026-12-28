# 認証のメールとお知らせのメールの送信ドメイン（Cloudflare Email Service の Email Sending）。Auth0 がこのドメインの差出人
# （noreply@<ゾーン>）で、SMTP からログインのコードなどを送る
# （auth0/email.tf。README.md の「メールの送信」）。メインアプリも、同じ差出人でお知らせのメールを送る
# （../wrangler.toml の send_email。../docs/deploy.md の「お知らせのメール」）。
#
# DNS レコード（cf-bounce.<ゾーン> の MX・SPF、cf-bounce._domainkey.<ゾーン> の DKIM、_dmarc.<ゾーン> の DMARC）は
# Email Service が作って持つもので、OpenTofu では管理しない。apply のあとに作られたことを確かめる。
resource "cloudflare_email_sending_subdomain" "main" {
  zone_id = data.cloudflare_zone.main.zone_id
  name    = var.zone_name

  # 送ったメールの中身を Activity log に残さない（ログインのコードが入るため）。作るときには反映されず、
  # 2 回目の apply で false になる（README.md の「初回の取り込み」）
  preview_enabled = false
}
