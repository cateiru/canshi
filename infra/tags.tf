# OpenTofu で管理しているリソースに、Cloudflare の Resource Tagging（公開ベータ）のキーと値のタグを付ける。
# タグはリソースの設定とは別に保存され、ダッシュボードや API（?tag=managed-by=opentofu など）で絞り込める。
# 確かめ方・付け直し方は README.md の「タグ」を参照。
#
# プロバイダ（5.29.0）にはタグのリソースがなく、新しいプロバイダも足さない（README.md の「OpenTofu のバージョン」）ため、
# terraform_data の local-exec で API を curl で呼ぶ。
#
# - 作るときに PUT でタグを丸ごと置き換える。対象・タグが変わると作り直しになり、もう一度 PUT する。
#   PUT が失敗すると terraform_data が tainted になり、次の apply でやり直す
# - 消すとき（対象から外したとき）にはタグを外さない。先に DELETE すると、続く PUT が失敗したときにタグが
#   空のまま残るため。管理をやめるときは手でタグを外す
# - ダッシュボードなどでタグを変えても、plan では差分にならない
# - Access の再利用可能なポリシー・Email Service の送信ドメイン（email.tf）・Web Analytics のサイト（web-analytics.tf）は
#   Resource Tagging の対象外のため付けない。
#   送信ドメインの DNS レコードは dns_record として付けられるが、Email Service が持つもので OpenTofu では管理しないため付けない

locals {
  # すべてのリソースに付けるタグ。キーには空白を使えない（英数字と _ . - だけ）
  common_resource_tags = {
    "managed-by" = "opentofu"
    service      = "canshi"
  }

  # キーは tofu apply -replace で指定するときの名前（README.md の「タグ」）
  tagged_resources = {
    d1_main = {
      resource_type = "d1_database"
      resource_id   = cloudflare_d1_database.main.uuid
      environment   = "production"
    }
    d1_preview = {
      resource_type = "d1_database"
      resource_id   = cloudflare_d1_database.preview.uuid
      environment   = "preview"
    }
    r2_media = {
      resource_type = "r2_bucket"
      resource_id   = cloudflare_r2_bucket.media.name
      environment   = "production"
    }
    r2_preview_media = {
      resource_type = "r2_bucket"
      resource_id   = cloudflare_r2_bucket.preview_media.name
      environment   = "preview"
    }
    access_admin = {
      resource_type = "access_application"
      resource_id   = cloudflare_zero_trust_access_application.admin.id
      environment   = "production"
    }
    access_app_preview = {
      resource_type = "access_application"
      resource_id   = cloudflare_zero_trust_access_application.app_preview.id
      environment   = "preview"
    }
    access_admin_preview = {
      resource_type = "access_application"
      resource_id   = cloudflare_zero_trust_access_application.admin_preview.id
      environment   = "preview"
    }
    access_lp_preview = {
      resource_type = "access_application"
      resource_id   = cloudflare_zero_trust_access_application.lp_preview.id
      environment   = "preview"
    }
  }
}

resource "terraform_data" "resource_tags" {
  for_each = local.tagged_resources

  # 値が変わると作り直しになり、provisioner がもう一度 PUT する
  triggers_replace = {
    account_id    = var.account_id
    resource_type = each.value.resource_type
    resource_id   = each.value.resource_id
    tags          = merge(local.common_resource_tags, { environment = each.value.environment })
  }

  # API トークンはコマンドラインに出さないよう、Authorization ヘッダーを標準入力から渡す
  provisioner "local-exec" {
    command = <<-EOT
      printf 'Authorization: Bearer %s\n' "$CLOUDFLARE_API_TOKEN" |
        curl -sS --fail-with-body -X PUT -H @- -H 'Content-Type: application/json' \
          --data "$TAGS_BODY" "https://api.cloudflare.com/client/v4/accounts/$ACCOUNT_ID/tags"
    EOT
    environment = {
      ACCOUNT_ID = self.triggers_replace.account_id
      TAGS_BODY = jsonencode({
        resource_type = self.triggers_replace.resource_type
        resource_id   = self.triggers_replace.resource_id
        tags          = self.triggers_replace.tags
      })
    }
  }
}
