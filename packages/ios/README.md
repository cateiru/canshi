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
- `CANSHI/CANSHI/Auth/`：ログインとトークンの管理
- `CANSHI/CANSHI/GraphQL/`：サーバーとの通信。`Generated/` は `make codegen` で作るもの
- `graphql/`：GraphQL のクエリ
- `.swift-format`：フォーマットと lint の設定

## コマンド

`packages/ios` で実行する。

```sh
make format   # Swift のファイルを整える
make lint     # 整っているかと、書き方の決まりを確かめる
make build    # シミュレータ向けにビルドする
make test     # 単体テストを動かす
make codegen  # GraphQL のクエリから Swift の型を作る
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

`packages/ios` を変えた PR では、CI（`.github/workflows/ios.yml`）が `make codegen-check`・`make lint`・`make test` を動かす。

## GraphQL

クエリは `graphql/*.graphql` に書き、`make codegen` で Swift の型を作ってコミットする。`schema.graphql` を変えて型が変わるときも
作り直す（忘れると CI が落ちる）。`id` を持つ型では必ず `id` を読む（`pnpm test` で確かめている）。

`Generated/Schema/SchemaConfiguration.swift` と `Generated/Schema/CustomScalars/` は、最初だけ作られ、後は上書きされない。
手で変えてよいのはこの 2 つだけ。

Apollo iOS の版を上げるときは、`project.xcproj` の版と、`Makefile` の `APOLLO_VERSION`・`APOLLO_CLI_SHA256`
（[リリース](https://github.com/apollographql/apollo-ios/releases)の `apollo-ios-cli.tar.gz` の SHA-256）をそろえて変え、
`make codegen` と `make test` を実行する。`Package.resolved` の変更もコミットする。

画面に出すデータは `GraphqlQuery` を `@State` で持ち、`.reading(_:)` を付けて読む。書き込みは `GraphqlClient.perform`、編集画面の
初期値は `GraphqlClient.fetch` を使う。手本は `ContentView.swift`。

## 接続先

リリースビルドは本番（`https://canshi.app`）、デバッグビルドは手元の開発サーバー（`http://localhost:3000`）につなぐ。
デバッグビルドの接続先は、Xcode の Scheme の Run にある環境変数で変えられる。

- `CANSHI_SERVER_URL`：接続先。例：`http://<Mac の IP アドレス>:3000`（実機から手元の Mac につなぐとき）

開発サーバーでは Auth0 を通らず、ブラウザに出る画面でメールアドレスを入れるだけでログインできる。トークンは接続先ごとに別に残る。
