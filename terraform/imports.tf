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
