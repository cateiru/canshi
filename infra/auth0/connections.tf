# ログインの方法（接続）。どれもだれでも新規登録できる。
# 接続を消すと、その接続のユーザーも Auth0 から消えるため、消せないようにしている。

locals {
  # 接続を使えるアプリケーション。Auth0 が最初に作る Default App は使わないため入れない
  canshi_client_ids = [
    auth0_client.app.id,
    auth0_client.app_development.id,
  ]
}

# メールアドレスとパスワード・パスキー
resource "auth0_connection" "database" {
  name     = "Username-Password-Authentication"
  strategy = "auth0"

  options {
    disable_signup         = false
    brute_force_protection = true

    authentication_methods {
      password {
        enabled = true
      }

      # パスキーはパスワードのある接続にしか作れない
      passkey {
        enabled = true
      }
    }

    # ログインのあとにパスキーの登録を勧める（「パスキーなしで続行」で飛ばせる）
    passkey_options {
      challenge_ui                   = "both"
      local_enrollment_enabled       = true
      progressive_enrollment_enabled = true
    }
  }

  lifecycle {
    prevent_destroy = true
  }
}

resource "auth0_connection_clients" "database" {
  connection_id   = auth0_connection.database.id
  enabled_clients = local.canshi_client_ids
}

# Google
resource "auth0_connection" "google" {
  name     = "google-oauth2"
  strategy = "google-oauth2"

  options {
    # google_client_id が null なら Auth0 の開発用のキーになる（ローカル開発のアプリケーションだけで使う）
    client_id = var.google_client_id
    scopes    = ["email", "profile"]
  }

  options_client_secret_wo         = var.google_client_secret
  options_client_secret_wo_version = var.google_client_id == null ? null : var.google_client_secret_version

  lifecycle {
    prevent_destroy = true
  }
}

# 本番のアプリケーションでは、本番用の OAuth クライアント（google_client_id）を設定するまで使わない。
# Auth0 の開発用のキーは本番では使えない（ログイン画面に警告が出て、ほかの制限もある）
resource "auth0_connection_clients" "google" {
  connection_id   = auth0_connection.google.id
  enabled_clients = var.google_client_id == null ? [auth0_client.app_development.id] : local.canshi_client_ids
}

# メールに届くコード（パスワードレス）。ログイン画面の「メールに届くコードでログイン」が
# connection=email で直接開く（src/features/auth/infrastructure/oidc.ts の AUTH0_EMAIL_CODE_CONNECTION）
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
