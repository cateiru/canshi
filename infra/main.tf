# API トークンは環境変数 CLOUDFLARE_API_TOKEN で渡す（README.md の「API トークン」）
provider "cloudflare" {}

locals {
  app_hostname   = coalesce(var.app_hostname, var.zone_name)
  admin_hostname = coalesce(var.admin_hostname, "admin.${var.zone_name}")
  lp_hostname    = coalesce(var.lp_hostname, "about.${var.zone_name}")

  # Access のアプリケーションのアイコン（メインアプリの PWA のアイコン）
  logo_url = "https://${local.app_hostname}/icons/icon-192.png"

  # Worker を名前で引く（id が Worker のタグ。存在しなければエラーにする）
  workers_by_name = { for worker in data.cloudflare_workers.all.result : worker.name => worker }
  app_worker      = local.workers_by_name[var.app_worker_name]
  admin_worker    = local.workers_by_name[var.admin_worker_name]
  lp_worker       = local.workers_by_name[var.lp_worker_name]
}

# --- 参照するだけのもの（ここでは作らない・変えない） ---

# ゾーンは Cloudflare Registrar でドメインを取ったときに作られる
data "cloudflare_zone" "main" {
  filter = {
    name = var.zone_name
  }
}

# Worker は wrangler（Workers Builds）がデプロイする。Access で守るプレビューの Worker の ID を引くために読む
data "cloudflare_workers" "all" {
  account_id = var.account_id
}
