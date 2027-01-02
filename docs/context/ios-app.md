# iOS アプリ

`packages/ios` のアプリ本体（#1226）。コマンドは [`packages/ios/README.md`](../../packages/ios/README.md)、
サーバーの API とログインは [mobile-app.md](mobile-app.md) にある。

## プロジェクトの設定

- **要確認** 対応する最低の iOS は 26.0（#1227）。今の見た目（Liquid Glass）が入った版で、古い見た目との出し分けをしなくて済む。
  27 の API を使うときは `if #available` で分ける。下げるのは後からでもできるが、上げると使えなくなる人が出る
- **要確認** アプリの ID は `app.canshi.CANSHI`（#1227）。ログインの戻り先の `app.canshi:/login/callback` は URL スキームで、
  アプリの ID と同じでなくてよい。ID は App Store Connect に登録した後は変えられないため、変えるならその前にする
- 開発の言語は日本語。コードに書いた文言が、そのまま日本語の文言になる
- プロジェクトのファイルは Xcode 27 からの `project.xcproj`。手で直したときは `xcodebuild -list` で読めるかを確かめる。
  書き方がわからないときは、写しを `xcodebuild -convert-project` で `pbxproj` にして直し、`"Xcode Project"` に戻すと得られる

## フォーマットとテスト

- フォーマットと lint は、Xcode に入っている `swift-format` だけを使う（#1227）。SwiftLint などを足すと、版をそろえる手間が増えるため
- 単体テストは Swift Testing で書く
- **決定** 画面のスナップショットテスト・VRT・E2E は、今は入れない（#1227）。見た目は Xcode のプレビューで確かめる

## CI

- **決定** `packages/ios` を変えた PR で、lint・ビルド・単体テストを動かす（#1227）。公開リポジトリでは、標準の macOS ランナーは
  Actions の無料枠を使わない
- ランナーは `xcode-27` を使う（標準のランナーの 1 つ）。`macos-latest` は Xcode 26 までしかなく、`project.xcproj` を
  「`project.pbxproj` がない」と言って開けない（#1265）
