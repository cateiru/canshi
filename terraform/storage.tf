# D1 と R2。中身（データ・マイグレーション）は wrangler で扱い、ここでは入れ物だけを管理する。
# データを失わないよう、Terraform からは削除できないようにする（prevent_destroy）。
# 名前を変えると作り直しになるため、変えるときは新しいものを作ってデータを移す。

resource "cloudflare_d1_database" "main" {
  account_id = var.account_id
  name       = var.d1_database_name

  read_replication = {
    mode = "disabled"
  }

  lifecycle {
    prevent_destroy = true
  }
}

resource "cloudflare_d1_database" "preview" {
  account_id = var.account_id
  name       = var.preview_d1_database_name

  read_replication = {
    mode = "disabled"
  }

  lifecycle {
    prevent_destroy = true
  }
}

# 写真・動画の本体。公開アクセス・カスタムドメインは付けず、アプリの /media/[assetId] から配信する
resource "cloudflare_r2_bucket" "media" {
  account_id = var.account_id
  name       = var.media_bucket_name

  lifecycle {
    prevent_destroy = true
  }
}

resource "cloudflare_r2_bucket" "preview_media" {
  account_id = var.account_id
  name       = var.preview_media_bucket_name

  lifecycle {
    prevent_destroy = true
  }
}
