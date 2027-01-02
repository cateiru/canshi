# 作業の文脈（docs/context）

コードや手順書を読むだけではわからない「決めたこと・その理由・ハマりどころ・残っている作業」を置く場所。
どの AI エージェント・人が作業しても、同じ前提から始められるようにする（#1023）。

## 使い方

1. 毎回、[working-agreements.md](working-agreements.md)（進め方の決まり）を読む
2. 下の「索引」から、触る場所に当てはまるファイルを読む
3. 作業でわかったことは、その作業の PR の中でここに書く（「書くときの決まり」を参照）

仕様と手順の正本は、コード・[`AGENTS.md`](../../AGENTS.md)・[`docs/deploy.md`](../deploy.md)・
[`src/db/README.md`](../../src/db/README.md)・[`docs/idea/design.md`](../idea/design.md)・各パッケージの `README.md` にある。
ここの内容と食い違っていたら、正本のほうを正しいものとして扱い、ここを直す。

## 印の意味

- **決定**：メンテナーが決めたこと。別の案と比べたうえで決めたものが多いため、蒸し返さない。変えたいときは先に確認する
- **要確認**：実装した側で決め、PR で確認を求めたまま、はっきりした答えをもらっていないこと。マージされているので今の動きとしては
  正しいが、メンテナーの意図とは限らない。変える依頼が来たら、この仕様を守ろうとしなくてよい
- 印のないもの：今の作りの事実や、作業で見つけたハマりどころ

「メンテナー」はこのリポジトリのオーナー（作業を依頼し、マージする人）、「利用者」はアプリを使う人を指す。
「オーナー」とだけ書いたときは、アプリの中の「家のオーナー」のこと。

## 索引

すべての作業で読むもの：

- [working-agreements.md](working-agreements.md)：PR・コミットの分け方、リリースノートを付けない場合、ヘルプに書かないもの

作業のしかた：

- [local-development.md](local-development.md)：手元の環境（Docker・pnpm・ローカルの D1・R2）で動かないとき
- [testing-and-ci.md](testing-and-ci.md)：テスト・VRT・E2E・ヘルプのスクリーンショットを書く・直すとき、CI が落ちたとき
- [operations.md](operations.md)：マイグレーション・本番への反映・依存の更新（`drizzle/`・`src/db/`・`wrangler.toml`）
- [web-architecture.md](web-architecture.md)：層の分け方・GraphQL・画面を静的にする計画（`src/presentation/graphql/`・新しい画面）
- [graphql-stage-2.md](graphql-stage-2.md)：GraphQL に機能をそろえた作業（#933 の段階 2）の設計の判断
- [graphql-stage-5.md](graphql-stage-5.md)：Web の画面を GraphQL に切り替える作業（#933 の段階 5）の判断と進み具合（`src/app/`・画面のコンポーネント）

機能・画面ごと（かっこの中の機能名は、`src/domain`・`src/application`・`src/infrastructure`・`src/presentation` の下のディレクトリ）：

- [ui.md](ui.md)：フォーム・動き・グラフ・アイコン・共通の部品（`packages/shared/`・`src/components/`・CSS）
- [cats-and-households.md](cats-and-households.md)：猫・家・招待・メモリー（`cats/`・`households/`）
- [records.md](records.md)：記録・タイムライン・写真・CSV 出力（`*-records/`・`timeline/`・`media/`・`record-exports/` など）
- [highlights.md](highlights.md)：ハイライト（記録からわかったことのカード）を足す・条件や並び順を変えるとき（`highlights/`）
- [image-processing.md](image-processing.md)：画像処理のコンテナ（`packages/image/`）
- [food.md](food.md)：ごはんの記録・商品・プリセット・共通のごはん商品（`feeding-*/`・`food-products/`・`catalog-food-products/`）
- [notifications.md](notifications.md)：通知・リマインダー・プッシュ・メール・運営からのお知らせ
- [external-access.md](external-access.md)：AI との接続（MCP）・API・カレンダーの購読（`external-access/`・`mcp/`・`api/`・`calendar-feeds/`）
- [accounts-and-inquiries.md](accounts-and-inquiries.md)：ログイン・アカウント・お問い合わせ（`auth/`・`users/`・`inquiries/`）
- [mobile-app.md](mobile-app.md)：スマホアプリから使うための API（`src/app/login/app/`・`src/app/api/app/`）
- [ios-app.md](ios-app.md)：iOS アプリの本体（`packages/ios/`）
- [public-pages.md](public-pages.md)：規約・ポリシー・LP・検索エンジン（`src/presentation/legal/`・`packages/lp/`・`public/robots.txt`）
- [admin.md](admin.md)：管理画面（`packages/admin/`）

残っているもの：

- [open-items.md](open-items.md)：順番や条件のある残りの作業

## 書くときの決まり

- **リポジトリは公開されている。公開してよいことだけを書く。** 次のものは書かない
  - 秘密・トークン・リソースやアカウントの ID・D1 のブックマーク
  - 個人の情報（メールアドレス・端末のパスや設定）、本番のデータの中身や件数
  - アクセス制御の細かい設定や、まだ直していない弱点の詳しい内容
- 今も効くことだけを書く。マージした日・適用した日・版・コミットの SHA のような済んだ状態は、Git と PR を見ればわかるため書かない
- 理由を一緒に書き、出典の issue・PR の番号を付ける
- 正本に書くべきこと（手順・DB の規約・デザインの決まり）は正本に書き、ここからはリンクする
- 古くなった記述は、それを古くした PR の中で直すか消す。「要確認」の答えをもらったら「決定」に変えるか、消す
- 新しいファイルを足したら「索引」にも足す。対象のパスを添え、いつ読むものかがわかるようにする
- エージェントが自分だけのメモリに残すのは、ここに書けないもの（個人の環境・公開できない情報）だけにする
