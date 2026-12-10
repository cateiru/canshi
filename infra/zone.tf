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
