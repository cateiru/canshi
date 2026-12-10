# OpenTofu で plan・apply する（Terraform では使わない）。考え方は ../versions.tf と同じで、プロバイダは
# 1 つのバージョンに固定し、自動では上げない（README.md の「バージョンを上げるとき」）。
terraform {
  required_version = "~> 1.13"

  required_providers {
    auth0 = {
      # OpenTofu では registry.opentofu.org/auth0/auth0 を指す。配布物は GitHub のリリース
      # （auth0/terraform-provider-auth0）の zip
      source = "auth0/auth0"
      # 1.64.0 は 2026-12-02 公開。2026-12-05（UTC）の HashiCorp の GitHub リポジトリへのサプライチェーン攻撃より前のもの。
      # 取得したものは .terraform.lock.hcl のハッシュで照合する（init は -lockfile=readonly で行う）
      version = "= 1.64.0"
    }
  }
}
