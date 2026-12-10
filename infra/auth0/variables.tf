variable "auth0_domain" {
  description = "Auth0 のテナントのドメイン。メインアプリのシークレット AUTH0_DOMAIN と同じ値"
  type        = string
  default     = "cateiru.jp.auth0.com"
}

variable "app_hostname" {
  description = "メインアプリのホスト名。ログインの戻り先（Callback URL・Logout URL）に使う"
  type        = string
  default     = "canshi.app"
}

variable "development_origin" {
  description = "ローカル開発の dev サーバーのオリジン。ローカル開発用のアプリケーションの戻り先に使う"
  type        = string
  default     = "http://localhost:3000"
}

variable "email_domain" {
  description = "認証のメールの差出人のドメイン。../email.tf で Cloudflare Email Service の送信ドメインにしたもの"
  type        = string
  default     = "canshi.app"
}

variable "cloudflare_email_api_token" {
  description = "Cloudflare Email Service の SMTP のパスワードにする API トークン（Email Sending（Edit）だけを持つもの。README.md の「メールの送信」）"
  type        = string
  sensitive   = true
}

variable "google_client_id" {
  description = "Google のログインに使う OAuth クライアントの ID。null なら Auth0 の開発用のキーを使い、本番のアプリケーションでは Google でログインできない"
  type        = string
  default     = null
}

variable "google_client_secret" {
  description = "google_client_id の OAuth クライアントのシークレット。書き込み専用で、state には残らない"
  type        = string
  default     = null
  sensitive   = true
  ephemeral   = true
}

variable "google_client_secret_version" {
  description = "google_client_secret を Auth0 へ送り直すときに 1 つ上げる番号（書き込み専用の値は、この番号が変わったときだけ送られる）"
  type        = number
  default     = 1
}
