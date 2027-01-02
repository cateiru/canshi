# CANSHI の iOS アプリ

SwiftUI で作る iPhone・iPad のアプリ。サーバーとは GraphQL（`/api/app/graphql`）で読み書きする。
決めたことと理由は [`docs/context/ios-app.md`](../../docs/context/ios-app.md)、使う API は
[`docs/context/mobile-app.md`](../../docs/context/mobile-app.md) にある。

## 必要なもの

Xcode 27 以降。プロジェクトのファイル（`project.xcproj`）が Xcode 27 からの形式のため、Xcode 26 では開けない。

## 構成

- `CANSHI/CANSHI.xcodeproj`：プロジェクト。`CANSHI/CANSHI`・`CANSHI/CANSHITests` に置いたファイルは、自動でターゲットに入る
- `CANSHI/CANSHI/`：アプリ
- `CANSHI/CANSHITests/`：単体テスト（Swift Testing）
- `CANSHI/CANSHI/Design/`：色・アイコンなど、いくつもの画面で使うもの。見た目は、それぞれのファイルのプレビューで確かめる
- `.swift-format`：フォーマットと lint の設定

## コマンド

`packages/ios` で実行する。

```sh
make format   # Swift のファイルを整える
make lint     # 整っているかと、書き方の決まりを確かめる
make build    # シミュレータ向けにビルドする
make test     # 単体テストを動かす
```

シミュレータは iPhone 18 Pro を使う。変えるときは `DESTINATION` を渡す。

```sh
make test DESTINATION='platform=iOS Simulator,name=iPhone Air'
```

イラストのアイコンと毛色（`Design/Illustrations/*.generated.swift`）は、Web の定義から作る。Web のアイコンを変えたら、
リポジトリのルートで書き出してコミットする。

```sh
pnpm ios:illustrations
```

`packages/ios` を変えた PR では、CI（`.github/workflows/ios.yml`）が `make lint` と `make test` を動かす。
