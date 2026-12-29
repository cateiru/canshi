# ハイライト

記録からわかったことを、1 枚のカードに 1 つずつ、文とグラフで伝える機能（#932）。カードを足す・条件や並び順を変えるときに読む。
はじめに作ったシャンプーのカード（`src/domain/highlights/cards/shampoo.ts`、#1145）が手本。

**決定** カードは 200 種類以上に増える前提で作る（#1145）。足すたびに共通のファイルを書き換える作りや、カードの数だけ
読み取り・往復が増える作りにしない。

## しくみ

| 場所 | 受け持つこと |
| --- | --- |
| `src/domain/highlights/cards/` | カード 1 種類ずつの定義（出す条件・文・グラフの値）。純粋な関数 |
| `src/domain/highlights/definition.ts` | カードと、カードの組の形（`HighlightCard`・`defineHighlightSet`） |
| `src/domain/highlights/index.ts` | カードの組の一覧（`HIGHLIGHT_SETS`）。すべてを求めて並べる |
| `src/domain/highlights/sources.ts` | カードの条件に使う記録と設定（`HighlightSources`） |
| `src/domain/highlights/highlight.ts`・`charts.ts` | カードの形と並び順・グラフ 13 種類の形 |
| `src/domain/highlights/calculations.ts`・`labels.ts` | どの記録でも使う計算と、数・日付の表し方 |
| `src/infrastructure/highlights/sources/` | `HighlightSources` の読み取り。記録ごとに 1 ファイル |
| `src/presentation/highlights/graphql.ts`・`chartGraphql.ts` | GraphQL（`Cat.highlights`） |
| `src/presentation/highlights/HighlightCard.tsx`・`charts/` | カードと、グラフの種類ごとの部品 |

- 文とグラフの値は、保存せずに読むたびに求める。Web とスマホアプリで同じ文と条件になるよう、画面では作らない
- グラフは見た目ではなく値で返す。`value` は描く大きさ、`valueText` は表示する文字（単位付き）。色・間引き方・余白は画面が決める
- 種類（`kind`）は、GraphQL でも enum にせず文字列で返す。enum にすると、カードを足すたびにスキーマが変わり、並行する PR が
  ぶつかるうえ、古い版のスマホアプリが知らない値を受け取るため。画面は `kind` を一覧のキーにだけ使い、`kind` で見た目を分けない
- 1 枚のカードの不具合でほかのカードまで消えないよう、例外は 1 枚ずつ捕まえてログに残し、そのカードだけを飛ばす

## カードを足す手順

今ある記録だけで決められるカードなら、触るのは 1・2 と、そのテストだけでよい。

1. `cards/<記録>.ts` に `HighlightCard` を 1 つ書き、同じファイルの `defineHighlightSet` の一覧に足す
   - `kind` は `shampooElapsed` のように、記録の名前から始める。公開した後は変えない。1 匹の猫に、同じ種類のカードは 1 枚まで
   - `recordedAt` には、もとになった記録のうち、いちばん新しいものの日時を入れる（並び順に使う）
   - 組の中のいくつかのカードで使う値は、`prepare`（1 つめの引数）でまとめて求める
   - メモリーへ移した猫にも出すカードにだけ `isShownForMemorial: true` を付ける
2. 新しい組を作ったら、`index.ts` の `HIGHLIGHT_SETS` に足す。ごはんのようにカードの多い記録は、
   `cards/feeding/` のようにディレクトリにして、まとまりや使う記録ごとに組を分ける。2 つの記録をまたぐカードは、別の組にする
3. 新しい記録・設定が要るときは、`HighlightSources` に足し、`src/infrastructure/highlights/sources/` に読み取りを書いて、
   `queries.ts` の `SOURCES` に足す（忘れると型のエラーになる）。`src/testing/highlights/evaluateHighlightSet.ts` の
   `EMPTY_SOURCES` には、記録がないときの値を足す
4. 条件の境目（回数・日数・日付の変わり目）を、`cards/<記録>.test.ts` で `evaluateHighlightSet` を使って確かめる。
   `src/presentation/highlights/graphql.test.ts` は、しくみと新しい読み取りだけを確かめ、カードごとには足さない
5. 新しい設定・書き込みで条件が変わるようにしたら、`src/presentation/graphql/client/cache.ts` でも `highlights` を読み直させ、
   `cache.test.ts` の一覧に足す。記録の書き込みは `refreshRecords`・`removeFromCatList` を使っていれば、足さなくてよい

カードを足すだけでは、`schema.graphql` は変わらない。グラフの種類を足すときは、`charts.ts`・`chartGraphql.ts` と、`cache.ts` の
`keys`、`highlights.graphql` の `HighlightChartFields`、`charts/HighlightChart.tsx` と開発用ページの見本
（`src/app/dev/highlights/samples.ts`）を合わせて変える。画面は 13 種類を 1 つのクエリで並べて読むため、違う型の
同じ名前の項目は、null になるかも含めて同じ型にする（`note` など）。

## 読み取り

- 猫が何匹でも、カードが何種類でも、D1 への往復は 1 回にする。読み取りは `highlightSource` で文だけを作り、`await` しない
- 文はカードごとではなく、記録ごとに 1 つを目安にし、同じ記録を使うカードで分け合う。足りない列・期間があれば、今ある読み取りを広げる
- 必要な列と期間だけを読む。シャンプーは、前回が何年も前のこともあり、件数も少ないため、期間を絞っていない。ごはん・水のように
  毎日増える記録では必ず期間を絞り、数か月より長い期間が要るカードには、日や月ごとに SQL で集計したものを読む
- **`db.batch` では、1 つの文で読む列の名前を重ねない。** drizzle は、D1 の batch の結果を、列の名前をキーにしたオブジェクトで受け取る。
  `cats.id` と `shampoo_records.id` のように同じ名前の列を両方読むと、片方が消えて後ろの値が 1 つずつずれる。
  D1 ではエラーにならないため、テスト用の DB（`src/db/testing/testDb.ts`）が代わりに失敗させる。両方要るときは別名を付ける
- 先の日付で入力された記録は数えない
- 補足の情報なので、読めなかったときは `highlights` だけが null になり、ねこのほかの項目は返る

## 画面の部品

- 部品は `highlights.graphql` の `HighlightCardFields` で読んだ値をそのまま受け取る。GraphQL のテストも同じフラグメントを使い、
  項目の読み忘れに気づけるようにする
- 見た目は `/dev/highlights` に固定の値で並べ、VRT で撮る。本物のカードは記録と「きょう」で変わるため
- 色はカード（`HighlightCard.module.css`）の `--highlight-*` で決め、グラフの CSS に色を直接書かない
- 図は `@nivo` を使わずに CSS で描き、大きさも測らない。一覧に何十枚も並ぶため
- 図形と、値の付かない目盛りは `aria-hidden` にする。値・内訳・補足は読ませる
- 移る先は、猫のページの記録の導線（`recordNav.ts`）の `recordType` から探す。見つからない種類（誕生日・記録の数など）は
  リンクにしない。リンクは文だけに付け、押せる範囲を CSS でカード全体に広げる
- 長い文字：商品・薬・掃除対象などの名前（`chart.module.css` の `.name`）は 2 行、メモの本文は 3 行で省略する。値は折り返しも
  省略もしない
- カードの文は、長くなっても省略せずに折り返す。文節で折り返す指定（`word-break: auto-phrase`）は Chromium だけで効く

## 決めたこと

- **決定** 変化がないことを伝えるカード（「先週とほぼ同じです」など）も作り、`placement: "last"` でいちばん後ろに並べる（#1145）
- **決定** 並び順は、誕生日の当日（`placement: "first"`）→ 気にしておきたいこと → いつもとの違い → 節目と予定 → 習慣と傾向。
  同じまとまりの中では、もとになった記録の新しい順（#1145）
- **決定** 条件に期間のないカード（「100 件になった」など）は、7 日間だけ出す（#1145）
- **決定** メモリーへ移した猫には、「いっしょにいた日」と、メモの「1 年前のきょう」だけを出す（#1145）。
  この 2 つを作るまでは、空になる
- **決定** 「ふだんの間隔」は、直近の記録の間隔の平均にする（#1145）
- **決定** 「シャンプーの時期」のように通知の設定の期間を使うカードは、その通知をオフにしている猫には出さない（#1145）
- **決定** 外部接続の API には公開しない（`internal`）。一度公開すると、互換性のない変更ができないため（#1145）
- **要確認** 「直近」は、新しいほうから 5 つの間隔にした。3 回以上の記録（間隔 2 つ）で求める（#1145）
- **要確認** シャンプーの間隔は日付で数え、同じ日の記録は 1 回とみなす。間隔が 0 日になり、平均が短くなるのを防ぐため。
  「ことしは N 回」は、記録の数をそのまま数える（#1145）
- **要確認** 「前回のシャンプーから、N 日たちました」は、ふだんの間隔がわからないとき（記録が 3 回未満）と、もう過ぎたときは、
  線の終わりにする日がないため、グラフを付けず文だけにする（#1145）
- **要確認** ふだんの間隔と「シャンプーの時期」の両方を過ぎたときは、「いつもとの違い」と「節目と予定」の 2 枚とも出る。
  似たカードを 1 枚にまとめるかは、カードがそろってから #1165 で決める（#1145）
