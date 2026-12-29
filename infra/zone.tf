# Bot Fight Mode は無効でなければならない。有効にすると ChatGPT の MCP コネクタからの DCR（POST /oauth/register）や、
# curl などからの API の呼び出しが 403 で止められる（docs/deploy.md の「MCP サーバー」節の「トラブルシューティング」）。
# Free プランではパス単位で除外できないため、ゾーン全体で無効にする。
#
# cloudflare_bot_management で書き込みまで管理すると、プロバイダ 5.29.0 は更新のたびにほかのボット対策の項目も
# まとめて送るため、ここでは読み取って確かめるだけにする（有効になっていれば plan・apply で警告が出る）。
# 無効にするときは、ダッシュボードの Security → Bots か Cloudflare CLI の `cf bot-management` で行う
check "bot_fight_mode_disabled" {
  data "cloudflare_bot_management" "main" {
    zone_id = data.cloudflare_zone.main.zone_id
  }

  assert {
    condition     = data.cloudflare_bot_management.main.fight_mode == false
    error_message = "${var.zone_name} の Bot Fight Mode が有効になっています。ChatGPT の MCP コネクタや API の呼び出しが 403 になるため、無効にしてください。"
  }
}

# Always Use HTTPS（http のアクセスを https へ 301 で転送するゾーン設定）を有効にする。
#
# http のまま開けるページがあるため（2026-12-29 の実測では、サイトマップに載っている 31 ページ
# すべてが http で 200 を返し、https へ転送されていなかった）。画面は Workers の静的アセットとして
# Worker を通さずに配信される（wrangler.toml の [assets]。Worker が先に処理するのは一部のパスだけ）
# ため、Worker や public/_redirects ではスキームの転送はできず、ゾーンの設定で入れる。
#
# プロバイダ 5.29.0 には、ゾーン設定をまとめて持つ cloudflare_zone_settings_override（v4 のリソース）は
# なく、設定ごとに持つ cloudflare_zone_setting を使う。まとめて持つ形は、上の Bot Fight Mode と
# 同じく、更新のたびに対象外の設定まで送ってしまうおそれがあるため、この形にする。
# このリソースを消すと、設定は既定値（off）に戻る。
resource "cloudflare_zone_setting" "always_use_https" {
  zone_id    = data.cloudflare_zone.main.zone_id
  setting_id = "always_use_https"
  value      = "on"
}
