# Cloudflare Web Analytics（アクセス解析）のサイト。使うのは LP だけで、メインアプリでは使わない（プライバシーポリシーの
# 「Cookie・端末のストレージとアクセス解析」の節）。
#
# ビーコンは LP の HTML に自分で埋め込む（packages/lp/src/layouts/BaseLayout.astro）。ゾーンの自動の差し込みは
# メインアプリにも入るため使わない。ゾーンの Web Analytics（canshi.app）はダッシュボードで無効にしてあり、ここでは
# 管理しない。有効に戻さないこと。
resource "cloudflare_web_analytics_site" "lp" {
  account_id   = var.account_id
  host         = local.lp_hostname
  auto_install = false
}

# LP のビルドに渡すトークン（Workers Builds の WEB_ANALYTICS_TOKEN。docs/deploy.md の「LP」節の「アクセス解析」）。
# LP の HTML にそのまま出る値なので、秘密ではない
output "lp_web_analytics_token" {
  description = "LP の Cloudflare Web Analytics のサイトのトークン"
  value       = cloudflare_web_analytics_site.lp.site_token
}
