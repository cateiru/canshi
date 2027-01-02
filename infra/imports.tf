# ダッシュボード・wrangler・Cloudflare CLI で作った既存のリソースを state に取り込む。
# 取り込んだあとは何もしない（state にあれば無視される）が、state を失ったときに作り直せるよう残しておく。
# 別のアカウントに一から作るときは、このファイルを消してから apply する（README.md の「別の環境に作るとき」）。

import {
  to = cloudflare_d1_database.main
  id = "${var.account_id}/1f5e487e-f87e-4896-8190-1ae4f4347ca3"
}

import {
  to = cloudflare_d1_database.preview
  id = "${var.account_id}/b88bd1c2-3cb6-4eac-b812-a5680ca44202"
}

import {
  to = cloudflare_r2_bucket.media
  id = "${var.account_id}/${var.media_bucket_name}/default"
}

import {
  to = cloudflare_r2_bucket.preview_media
  id = "${var.account_id}/${var.preview_media_bucket_name}/default"
}

import {
  to = cloudflare_zero_trust_access_policy.admin_preview
  id = "${var.account_id}/949169a0-ea8f-4ab6-99c5-e242da3ede2b"
}

import {
  to = cloudflare_zero_trust_access_application.admin
  id = "accounts/${var.account_id}/043df881-972c-407f-99d8-179353f8fa5b"
}

import {
  to = cloudflare_zero_trust_access_application.app_preview
  id = "accounts/${var.account_id}/664cd3ac-94dd-4805-8a3c-de64eeab3ce1"
}

import {
  to = cloudflare_zero_trust_access_application.admin_preview
  id = "accounts/${var.account_id}/b420a76d-5c86-4de6-9c55-48ec67a17514"
}

import {
  to = cloudflare_zone_setting.always_use_https
  id = "924f9954d9679091a3f2a71f546bf705/always_use_https"
}
