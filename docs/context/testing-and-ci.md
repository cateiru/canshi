# テスト・VRT・CI

コマンドは [`README.md`](../../README.md) と各パッケージの `README.md` にある。

## Playwright・reg-suit の配置

- メインアプリのテストは `e2e/app/`、管理画面・共通の部品・LP・メールの VRT は `e2e/<対象>/` に置く（#1071）
- `e2e/configs/` の各設定は `testDir` で対象を選ぶ。`webServer.cwd` は、起動コマンドがワークスペースを読めるようリポジトリのルートを指す
- reg-suit の設定（`regconfig*.json`）も `e2e/configs/` に置き、`--config` で渡す（`pnpm vrt:reg` など）。`--config` と、設定の中の
  `core.workingDir`・`core.actualDir` は、設定ファイルの場所ではなく、一番近い `package.json` のディレクトリ（リポジトリのルート）を
  起点にするため、`../` を付けない（#1119）
- reg-suit は、`--config` のパスを間違えても設定がないとは言わず、既定の設定で進む。`directory_contains_actual_images` がないという
  ENOENT で落ちたら、画像ではなく `--config` のパスを疑う。`-v` を付けると `Failed to load config file` が出る（#1119）
- reg-suit はテスト名と `test.describe` の名前から作ったファイル名で画像を照合する。spec を分割するときも名前の組み合わせを保つ

## CI は本番と同じ形で動かす

- **CI の E2E・VRT は、開発サーバーではなく、ビルドしたファイルと Worker（`wrangler dev`）で動かす**
  （`e2e/configs/playwright.base.config.ts` の `webServer`）。開発サーバーでは、CSS の順番や、HTML がどの URL でも同じことによる違いが
  出ず、Next.js をやめるときに、CI がすべて通ったまま本番だけ見た目が変わるところだった（#1037）
- 手元の `pnpm e2e`・`pnpm vrt` は、これまでどおり開発サーバーを使う。CI だけで落ちるときや、画像を CI と比べるときは、先に
  `pnpm e2e:serve` で起動しておく（起動済みのサーバーが使われる）
- `pnpm e2e:serve` は、レート制限だけを外した `wrangler.toml` の写し（`wrangler.e2e.toml`）で起動する。1 人のユーザーで続けて操作する
  E2E は GraphQL の上限（1 分に 300 回）に届き、画面に「短い時間に操作が集中しています」と出て、関係のないテストが落ちるため
- 同じローカルの D1 を使うため、開発サーバーと同時には動かさない

## VRT に足すもの

- **決定** 新しいページと、新しい見た目の状態（ダイアログの中身の出し分けなど）を足したら、同じ PR で `e2e/app/vrt.spec.ts` に
  ケースを足す。既存の VRT がダイアログを開かないから差分が出ない、で済ませない（#424・#442）。固定のデータが要るなら
  `e2e/fixtures/vrt-seed.sql` に足す。ダイアログは `takeSnapshot(page, testInfo, { fullPage: false })` で撮る
- 記録を 1 件ずつ編集するページは、対象にしていない
- 実行した日で変わるものや、E2E の環境では出せないものは、`/dev/*` のページに固定のデータで置いて撮る
  （`poop-chart`・`error-page`・`record-icons`・`bcs-illustrations`・`legal-changes`）

## VRT・E2E を書くとき

- URL は、画面が切り替わるより少し早く変わる。`toHaveURL` の後に、前のページにもあるもの（見出し・同じ名前のリンクや画像）を読むと、
  前のページを読むことがある。移った先のページにしかないものが見えるのを待ってから読む（#1037）。検索のように同じページの中で URL だけが
  変わるときも同じ。前の一覧にもあるボタンを押すと、結果に置き換わる瞬間に当たって押したことにならない（#1120）
- 削除や保存のボタンを押したら、終わったこと（一覧から消えるなど）が見えるのを待ってから `page.goto` する。待たずに移ると送信が取り消され、
  ずっと後の手順で落ちる（#1120）
- 失敗すると後片付けが飛ぶテストでは、残ったデータのせいでやり直しも落ち続ける。`testInfo.retry > 0` のときに、先に片付ける
- 同じテストデータを消す後片付けがあるため、手元で並べて流すとまれに落ちる。CI と同じく `--workers=1` で流し直して確かめる
- `page.goto` の直後は、ハイドレーションの前に押しても react-aria のボタンが反応しない。ダイアログ・メニューを開くときは
  `e2e/app/helpers.ts` の `pressUntilVisible` を使う（#834）。押すたびに新しく作られるもの（招待 URL の発行・家の作成）では、
  二重に作らないよう `timeout` を長くする
- VRT では、ブラウザの `new Date()` を固定している（`e2e/configs/playwright.vrt.config.ts` の `vrtNow`）。年齢・経過日数・「きょう」・
  グラフの期間・フォームの日時の初期値は画面で計算するため、マスクせずにそのまま撮る。以前は D1 の `unixepoch()` とずれるため見送っていたが、
  画面がサーバーの日時と比べて計算することはなくなった（#1120）
- ログイン日時・発行した日時のようにサーバーの日時で決まるものは、時計を固定しても変わる。`showFixedText` で固定の値にする。
  `textContent` を書き換えると、ハイドレーションの前だったときに React がページ全体を描き直し、文字も横幅も元に戻る（#880・#930）
- VRT は、端末で動きを減らす設定（`reducedMotion: "reduce"`）で撮る。グラフなどの JavaScript のアニメーションを止めるため、
  `waitForTimeout` で終わるのを待たない（#1120）
- `takeSnapshot` は、読み込み中の表示・ページの移動のアニメーション・画像の読み込みが終わるのを待ってから撮る。グラフは待たないため、
  テストの中で `expectChartDrawn` を使って待つ。`svg` が見えるのを待つだけでは、ヘッダーのアイコンに当たる（#1120）
- 猫を消すときは `deleteCat`、入力するときは `fillAndKeep` を使う
- `fullPage` で撮る前にスクロールしていると、フッターなどのマスクがスクロールした分だけずれる。テストの中で先頭へ戻してから撮る。
  `takeSnapshot` の中で毎回戻すと、ホバーの状態が外れる（#809）
- フォーカスの枠を消したいときに `blur()` を使うと、react-aria が 1 フレーム後にフォーカスを戻して揺れる。
  ダイアログ自体に `focus()` する（#809）
- 閉じた折りたたみの中身は `getByRole` で見つからない。開いてから操作する（#468）
- `storageKey` を付けた部品の単体テストでは、`afterEach` で `localStorage.clear()` する。開閉の状態が次のテストに残る（#547）
- 大きなバイト列を `toEqual` で比べると、CI で時間切れになる。`Buffer.compare` を使う（#872）
- ハイドレーションとの競合を手元で再現するときは、CDP の CPU の制限（20 倍）を使う。通信を遅らせるだけでは再現しない（#930）

## 見た目の変更を確かめるとき

- **決定** 実際のブラウザに近い条件だけでなく、VRT と同じ条件でも測る。Playwright は既定で `--hide-scrollbars` を付け、
  `isMobile: true` ではスクロールバーが中身に重なるため、スクロールバーの幅が 0 になる。スクロールバーが出る状態は
  `ignoreDefaultArgs: ["--hide-scrollbars"]` で見る（#712）
- **決定** push したら、PR のコメントにある reg-suit のレポートの画像を見て、意図どおりの差分かを確かめてから報告する
  （#712）。レポートのファイルは gzip で配られるため、`curl` では `--compressed` を付ける

## CI の読み方

- VRT は、意図どおりの差分でも失敗になる。マージした後の `main` でも同じ。`ci` と `vrt*` を分けて見る
- VRT はマージベースのコミットの画像と比べる。比べる画像がないときは、全件が「新規」になる。揺れの原因が `main` 側の画像に
  あるときは、同じ PR で直しても差分は消えない。別の PR で先に直す（#809）
- E2E と VRT の揺れは、CPU を制限すると手元でも出やすい（CDP の `Emulation.setCPUThrottlingRate` の 4〜6 倍）。落ちたときの画面と、
  その直前の操作を見て、何を待っていないのかを確かめる。待つ時間を延ばすだけでは直らない（#1120）
- PR に `/e2e` とコメントすると E2E が動き、その後の push でも動く。`e2e-comment.yml` は `main` のものが使われるため、
  直しても PR の中では確かめられない。push と重なって取り消されたときは、再実行で戻る
- メインアプリの VRT は「使わないファイル」の一覧（`.github/workflows/vrt.yml` の `APP_IGNORE_PATTERNS`）で動かすかを決める。
  メインアプリが使わないパッケージやワークフローを足したら、ここにも足す（#850）。管理画面・LP が取り込むファイルを増やしたら、
  同じファイルの `decide` の行と、Workers Builds の Build watch paths（[`docs/deploy.md`](../deploy.md)）の両方に足す
- レビューの 👍 が付いても、CI が終わっているとは限らない。完了とする前に `gh pr checks` も見る

## ヘルプのスクリーンショット

- `pnpm help:screenshots` はすべての画像を書き換える。日時だけが変わった画像は `git checkout -- public/images/help/` で戻し、
  必要な画像だけを残す
- 撮影は 1 つの大きなテストのため、遅い dev サーバーでは保存待ちの 5 秒を超えて途中で止まる。`e2e/configs/playwright.help-screenshots.config.ts` を
  読み込んで `expect.timeout` だけを延ばした設定を、リポジトリの外に置いて使うと最後まで撮れる
- LP も同じ画像を使うため、撮り直すと `vrt-lp` にも差分が出る
