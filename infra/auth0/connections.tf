# ログインの方法（接続）。メールに届くコードだけにしていて、だれでも新規登録できる。ログインの入り口を 1 つにするため、
# パスワード・パスキーと Google などのソーシャルログインは使わない（#646。docs/deploy.md の「ログイン（Auth0）」節）。
# 接続を消すと、その接続のユーザーも Auth0 から消えるため、消せないようにしている。

locals {
  # 接続を使えるアプリケーション。Auth0 が最初に作る Default App は使わないため入れない
  canshi_client_ids = [
    auth0_client.app.id,
    auth0_client.app_development.id,
  ]
}

# メールに届くコード（パスワードレス）。ログイン画面の「ログイン・新規登録」が connection=email で直接開く
# （src/features/auth/infrastructure/oidc.ts の AUTH0_CONNECTION）
resource "auth0_connection" "email" {
  name     = "email"
  strategy = "email"

  options {
    name                   = "email"
    disable_signup         = false
    brute_force_protection = true

    from     = local.email_from
    subject  = "CANSHI のログインコード: {{ code }}"
    syntax   = "liquid"
    template = file("${path.module}/templates/email_code.html")

    # 6 桁・5 分
    totp {
      length    = 6
      time_step = 300
    }
  }

  lifecycle {
    prevent_destroy = true
  }
}

resource "auth0_connection_clients" "email" {
  connection_id   = auth0_connection.email.id
  enabled_clients = local.canshi_client_ids
}
