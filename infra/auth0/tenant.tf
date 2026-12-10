# テナントの設定。書いていない項目は Auth0 の既定値のまま（OpenTofu では変えない）
resource "auth0_tenant" "this" {
  # ログイン画面・メールに出る名前とアイコン
  friendly_name = "CANSHI"
  picture_url   = local.logo_url

  # ログイン画面を日本語だけにする（ブラウザーの言語にかかわらず日本語で出す）
  enabled_locales = ["ja"]
}

# ログイン画面（Universal Login）の流れ
resource "auth0_prompt" "this" {
  # 新しい Universal Login で、先にメールアドレスだけを聞く（Identifier First）。パスキーは、この画面の
  # 「パスキーを使用して続行する」から使う
  universal_login_experience = "new"
  identifier_first           = true
}
