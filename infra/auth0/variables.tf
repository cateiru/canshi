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

variable "previous_app_hostnames" {
  description = "ホスト名を移すあいだだけ、ログインの戻り先（Callback URL・Logout URL）に残す古いメインアプリのホスト名"
  type        = list(string)
  default     = []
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
