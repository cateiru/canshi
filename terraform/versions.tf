# OpenTofu で plan・apply する（Terraform では使わない）。
# プロバイダのバージョンは 1 つに固定し、自動では上げない。2026-12-05（UTC）の HashiCorp の GitHub リポジトリへの
# サプライチェーン攻撃より前に公開されたものを使う。上げるときの手順は README.md の「バージョンを上げるとき」を参照。
terraform {
  # OpenTofu はこの件の影響を受けていないため、1 つのバージョンには固定しない。
  # CI（.github/workflows/opentofu.yml）は決めたバージョンを SHA-256 で照合して使う
  required_version = "~> 1.13"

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
