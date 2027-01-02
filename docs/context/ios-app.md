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

## 色と文字

- 色はアセット（`Assets.xcassets/Base`・`Accent`）に置き、`Color.ink` のように名前で使う。コードに 16 進の値を書かない。
  ライト・ダークとコントラストは iPhone の設定に従うため、アプリの中では分岐せず、アセットの出し分けに任せる（#1228）
- アクセントカラーは `View.accentTheme(_:)` で変える。標準の部品の `tint` もそろう。値の名前は Web の `data-accent` と同じ。
  明るい `fill` には文字の色として `onAccent` を、`soft` には `strong` を組み合わせる。背景の上に直接置く文字・印は `strong` にする
- **要確認** デザインにない色は、実装した側で決めた（#1228）。コントラストを上げたときの `inkMuted`・`hairline` は Web と同じ割合、
  ダークの `destructiveText` は Web の `--color-error-strong`、ダークの `noticeBackground` は iOS の標準の灰色に合わせた
- 文字は Dynamic Type の段階（`.body`・`.headline` など）をそのまま使い、大きさを数字で指定しない。使い分けは
  `FoundationsPreview.swift` の見本にある

## イラストのアイコン

- アイコンの形と毛色は Swift に書き写さず、Web の定義（`RecordIcons`・`CoatArt`）から `pnpm ios:illustrations` で作る（#1228）。
  39 個のパスを手で写すと誤りに気づけず、Web で直したときにもずれるため。`*.generated.swift` は手で直さない。
  Web の側を変えて書き出し忘れると、`pnpm test`（`src/testing/ios-illustrations`）が落ちる
- SVG の文法（相対座標・弧・`transform`）は生成するときに解き、Swift では絶対座標の M・L・C・Z だけを読む。生成が対応していない
  書き方をアイコンに使うと、生成が失敗する
- 使うときは `IllustrationIcon(.feeding)`。猫の毛色は `View.catCoat(_:)` で、画面や行ごとにまとめて渡す
- **要確認** ダークの毛色ごとの輪郭は Web と同じ色にした（#1228）。デザインの「きょう（ダーク）」では、黒い猫の塗りが Web より明るく、
  輪郭は変わらない。Web の値はメンテナーが決めたもの（#554）なので、そちらを優先した

## いくつもの画面で使う部品

- 部品は `Design/Components/` に置く（#1228）。一覧・区切り・移る印・タブ・シートは標準のもの（`List` の insetGrouped・
  `NavigationLink` など）に任せ、標準にないものだけを作る。行（`ItemRow`）も、`List` の中に置く中身だけを持つ
- ツールバーの主な操作は `AccentToolbarItem` を使う。標準の `glassProminent` は、ラベルに色を付けても印が白のままで、明るい
  アクセントカラーの上では見えにくい
- 猫の画像（`CatAvatar`）の背景は、毛色が沈まないように、黒・灰色の系統を寒色、ほかを暖色にした。**要確認** デザインにあるのは
  2 匹ぶんの色だけで、残りの毛色の分け方はここで決めた
- 5 色とライト・ダークは `ComponentsPreview.swift` のプレビューで確かめる

## GraphQL

- 型の生成とキャッシュがそろっているため、Apollo iOS を使う（#1229）。画面からは直接使わず、`GraphqlClient` を通す
- 生成した型は、別のパッケージに分けず、アプリのターゲットに入れる。プロジェクトは何も書かなければ `MainActor` になる設定のため、
  `markTypesNonisolated` で `nonisolated` を付けて生成する。Swift 6.2 からの既定の分離に対応するための、Apollo の設定
- **要確認** 接続先は、リリースビルドを本番、デバッグビルドを手元の開発サーバーに固定し、デバッグビルドだけ環境変数で変えられる（#1229）。
  開発中のアプリで本番の記録を書き換えないようにするため。アプリの中で切り替える画面は作っていない
- 実機から Mac の IP アドレスに http でつなぐには、ATS の例外（`NSAllowsLocalNetworking`）が要る。デバッグビルドだけに
  `Debug-Info.plist` で足す。シミュレータは例外がなくてもつながるため、消しても気づけない
- 失敗は `RequestError` にまとめ、`kind` で分ける。一部の項目だけのエラーも、Web と同じく全体の失敗にする
- エラーのある応答はキャッシュに残さない。Apollo の標準のままだと、見つからなかった猫が「null を正しく読めた」ものとして残り、
  次に開いたときにエラーにならない
- 書き込みの後は、どの一覧が変わるかを書き込みごとに書かず、見えている画面のデータをすべて読み直す（#1229）。見えていない画面は、
  次に見えたときに必ず読み直す。Web の `updates` のような一覧を持つと、書き込みを足すたびに書き忘れが起きるため。同時に見えている
  データは数個なので、通信は多くならない
  - 失敗した書き込みの後も読み直す。応答を受け取れなかっただけで、書き込みは終わっていることがあるため
  - ログアウト・アカウントの削除では読み直したくない（Web の `cache.ts` と同じ理由）。作るときに、読み直さない書き込みを足す（#1230）
  - 削除したものは、読み直しが終わるまで一覧に残る。気になるなら、先に外すしくみを足す
- 読み直しは、前の読み込みを取り消してから始める。書き込みの前に読み始めた古い値が、後から届いて上書きしないようにするため
- 読んだデータは端末に保存しない（メモリーだけ）。Cookie と HTTP のキャッシュも使わない

## フォーマットとテスト

- フォーマットと lint は、Xcode に入っている `swift-format` だけを使う（#1227）。SwiftLint などを足すと、版をそろえる手間が増えるため
- 単体テストは Swift Testing で書く
- `make test` が「Failed to create a bundle instance」で、テストを始める前に落ちたことが一度ある（#1228）。原因はわかっていない。
  コードを変えずに動かし直すと通った
- `init` の中で `self.init` を呼ぶ `extension` を、プレビューと同じファイルに置くと、プレビューだけがビルドに失敗することがある。
  `static func` にすると避けられる（#1228）
- **決定** 画面のスナップショットテスト・VRT・E2E は、今は入れない（#1227）。見た目は Xcode のプレビューで確かめる

## CI

- **決定** `packages/ios` を変えた PR で、lint・ビルド・単体テストを動かす（#1227）。公開リポジトリでは、標準の macOS ランナーは
  Actions の無料枠を使わない
- `schema.graphql` だけを変えた PR でも動かし、Swift の型の作り忘れを見つける（#1229）
- ランナーは `xcode-27` を使う（標準のランナーの 1 つ）。`macos-latest` は Xcode 26 までしかなく、`project.xcproj` を
  「`project.pbxproj` がない」と言って開けない（#1265）
