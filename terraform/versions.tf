# OpenTofu で plan・apply する（Terraform では使わない）。OpenTofu とプロバイダのバージョンは 1 つに固定し、
# 自動では上げない。プロバイダは 2026-12-05（UTC）の HashiCorp の GitHub リポジトリへのサプライチェーン攻撃より前に
# 公開されたものを使う。上げるときの手順は README.md の「バージョンを上げるとき」を参照。
terraform {
  # 1.13.10 は 2026-11-24 公開。CI（.github/workflows/opentofu.yml）も同じバージョンを SHA-256 で照合して使う
  required_version = "= 1.13.10"

  required_providers {
    cloudflare = {
      # OpenTofu では registry.opentofu.org/cloudflare/cloudflare を指す。配布物は Terraform Registry と同じ
      # GitHub のリリース（cloudflare/terraform-provider-cloudflare）の zip
      source = "cloudflare/cloudflare"
      # 5.29.0 は 2026-11-11 公開。範囲で書かず、1 つのバージョンに固定する。
      # 取得したものは .terraform.lock.hcl のハッシュで照合する（init は -lockfile=readonly で行う）
      version = "= 5.29.0"
    }
  }
}
