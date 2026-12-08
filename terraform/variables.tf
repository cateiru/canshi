# 公開リポジトリに書かない値（アカウント ID・Access のポリシーの対象のメールアドレス）は既定値を持たせず、
# Git の管理外の terraform.tfvars で渡す（terraform.tfvars.example を参照）。
# それ以外は今の CANSHI の値を既定値にしている。

variable "account_id" {
  description = "Cloudflare のアカウント ID"
  type        = string
}

# --- ドメイン ---

variable "zone_name" {
  description = "CANSHI のドメインのゾーン（Cloudflare Registrar で取得し、同じアカウントで管理しているもの）"
  type        = string
  default     = "canshi.app"
}

variable "app_hostname" {
  description = "メインアプリのホスト名。null ならゾーンの名前と同じ（wrangler.toml の routes と揃える）"
  type        = string
  default     = null
}

variable "admin_hostname" {
  description = "管理画面のホスト名。null なら admin.<ゾーンの名前>（packages/admin/wrangler.jsonc の routes と揃える）"
  type        = string
  default     = null
}

variable "previous_app_hostnames" {
  description = "ホスト名を移すあいだだけ、ログインの Redirect URL に残す古いメインアプリのホスト名"
  type        = list(string)
  default     = []
}

variable "previous_admin_hostnames" {
  description = "ホスト名を移すあいだだけ、管理画面の Access で守り続ける古い管理画面のホスト名"
  type        = list(string)
  default     = []
}

# --- Worker（wrangler と Workers Builds が作るもの。ここでは名前で参照するだけ） ---

variable "app_worker_name" {
  description = "メインアプリの Worker の名前（wrangler.toml の name）"
  type        = string
  default     = "canshi"
}

variable "admin_worker_name" {
  description = "管理画面の Worker の名前（packages/admin/wrangler.jsonc の name）"
  type        = string
  default     = "canshi-admin"
}

# --- D1・R2 ---

variable "d1_database_name" {
  description = "本番の D1（wrangler.toml の d1_databases）"
  type        = string
  default     = "canshi-db"
}

variable "preview_d1_database_name" {
  description = "Worker Previews 専用の D1（wrangler.toml の previews.d1_databases）"
  type        = string
  default     = "canshi-preview-db"
}

variable "media_bucket_name" {
  description = "本番のメディア用 R2 バケット（wrangler.toml の r2_buckets）"
  type        = string
  default     = "canshi-media"
}

variable "preview_media_bucket_name" {
  description = "Worker Previews 専用のメディア用 R2 バケット（wrangler.toml の previews.r2_buckets）"
  type        = string
  default     = "canshi-media-preview"
}

# --- Access ---

variable "access_tag" {
  description = "CANSHI の Access のアプリケーションに付けるタグ（アカウントに作成済みのもの）"
  type        = string
  default     = "canshi"
}

# アカウントで共有している IdP と再利用可能なポリシー。ほかのプロジェクトのアプリも使っているため、
# ここでは ID で参照するだけで管理しない。一覧のデータソースで引くと、ほかのプロジェクトのポリシーの
# 対象（メールアドレス）や IdP の設定まで state に入るため、ID を直接渡す（README.md の「変数」）

variable "account_members_policy_id" {
  description = "Cloudflare のアカウントのメンバーを許可する再利用可能なポリシー（Cloudflare account members）の ID"
  type        = string
  default     = "46fd1375-ede9-4d0c-8e90-f3e039a1b06a"
}

variable "account_members_idp_id" {
  description = "Cloudflare のアカウントのメンバーでログインする IdP（種類 cloudflare）の ID"
  type        = string
  default     = "70762499-22b8-4e90-b057-9894427c8f40"
}

variable "one_time_pin_idp_id" {
  description = "メールで届くコードでログインする IdP（種類 onetimepin）の ID"
  type        = string
  default     = "cc03bc93-9656-48e3-b94a-294e42fd42aa"
}

variable "passkeys_idp_id" {
  description = "パスキーでログインする IdP（種類 passkeys）の ID"
  type        = string
  default     = "e9c3d95d-4c54-44ca-9f09-a5e07c0e882c"
}

variable "app_user_emails" {
  description = "メインアプリにログインできる人のメールアドレス（SaaS OIDC アプリのポリシー）"
  type        = list(string)
  sensitive   = true
}

variable "admin_preview_emails" {
  description = "管理画面のプレビューの URL を開ける人（管理者）のメールアドレス"
  type        = list(string)
  sensitive   = true
}
