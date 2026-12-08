# Terraform とプロバイダのバージョンは、2026-12-05（UTC）の HashiCorp の GitHub リポジトリへの
# サプライチェーン攻撃（リリースの署名鍵などが流出したおそれがある）より前に公開されたものに固定する。
# 上げるときの手順は README.md の「バージョンを上げるとき」を参照。
terraform {
  # 1.15.9 は 2026-08-19 公開。CI（.github/workflows/terraform.yml）も同じバージョンを SHA-256 で照合して使う
  required_version = "= 1.15.9"

  required_providers {
    cloudflare = {
      source = "cloudflare/cloudflare"
      # 5.29.0 は 2026-11-11 公開。範囲で書かず、1 つのバージョンに固定する。
      # 取得したものは .terraform.lock.hcl のハッシュで照合する（init は -lockfile=readonly で行う）
      version = "= 5.29.0"
    }
  }
}
