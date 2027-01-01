# DB 設計規約

Cloudflare D1（SQLite 互換）上で Drizzle ORM を使う際に、以降の全テーブルが従う共通規約をまとめる。

## マイグレーション運用フロー

- スキーマ定義は `src/db/schema/*.ts` に配置し、`src/db/schema/index.ts` からまとめて export する
- `pnpm db:generate`（`drizzle-kit generate`）でスキーマ定義から SQL マイグレーションファイルを `drizzle/` 配下に生成する
- 生成したマイグレーションは `pnpm db:migrate:local`（`wrangler d1 migrations apply DB --local`）でローカル D1 に適用する
  - 本番適用は `pnpm db:migrate:remote`（`--remote`）。実行タイミング・認証情報は `docs/deploy.md` を参照
- drizzle-kit 自身のマイグレーター（`drizzle-kit push` 等）は使わない。D1 はネットワーク越しの直接接続ができないため、`wrangler d1 migrations apply` に運用を統一する
- `wrangler.toml` の `[[d1_databases]].migrations_dir` を `drizzle` に設定し、drizzle-kit の出力先と wrangler の適用先を一致させている

## 共通カラム規約

- すべての記録テーブルは `cat_id`（`cats.id` への外部キー）を持つ。例外は「支出記録」の節を参照
- すべての記録テーブルは、その記録を代表する発生日時（UTC の datetime、`integer` の unix タイムスタンプで保持）を 1 列持つ。列名はテーブルのドメインに合わせてよいが、どの列が代表の発生日時かを次の一覧で管理する。タイムライン機能（`14`）はこの一覧に従って各テーブルを集約する

  | テーブル             | 代表の発生日時列  |
  | -------------------- | ------------------ |
  | `feeding_records`    | `occurred_at`       |
  | `poop_records`       | `occurred_at`       |
  | `weight_records`     | `occurred_at`       |
  | `vomit_records`      | `occurred_at`       |
  | `water_records`      | `occurred_at`       |
  | `shampoo_records`    | `performed_at`      |
  | `brushing_records`   | `performed_at`      |
  | `cleaning_records`   | `performed_at`      |
  | `symptoms`           | `onset_at`          |
  | `medication_doses`   | `occurred_at`       |
  | `hospital_visits`    | `visited_at`        |
  | `memo_records`       | `recorded_at`       |

  （`medications` 自体は予定・マスタ的な情報のため、タイムラインの対象は実績である `medication_doses` とする）

  （`memo_records.recorded_at` は、日付を残さないメモでは NULL になる。NULL のメモはタイムラインの対象外で、
  一覧と MCP の `list_memos` からだけ読む）

- 記録テーブルには、一覧を新しい順に読むための「絞り込みの列＋代表の発生日時列」の複合インデックスを設定する（`0057`）。
  絞り込みの列は基本は `cat_id` で、`cleaning_records` は `cleaning_target_id`、`medication_doses` は `medication_id`
  （掃除対象ごと・薬ごとに一覧するため）。SQLite は外部キーの列に自動でインデックスを作らないため、インデックスがないと
  全猫の記録を走査することになる。新しい記録テーブルを追加するときも同様に設定する
  - ごはん記録の明細（`feeding_record_items`）は、記録ごとにまとめて読むため `feeding_record_id` にインデックスを設定する
    （`0061` で、商品がごはん記録に使われているかを調べるため `food_product_id` にもインデックスを追加した）

- 記録テーブル（上の一覧の 12 テーブルと `medications`・`expense_records`）は `deleted_at`（nullable の timestamp、`0063`）を持ち、
  記録の削除は行を消さずに `deleted_at` に削除日時を入れる論理削除にする
  - `deleted_at` が NULL でない行は削除済みとして、一覧・タイムライン・集計・通知の判定・MCP・写真の参照の権限確認
    （`src/infrastructure/media/recordOwner.ts`）など、すべての読み取りと更新から除く。記録テーブルを読む・
    更新するクエリを追加するときは、必ず `isNull(<table>.deletedAt)` を条件に含める
  - 削除済みの記録を見る画面・復元する操作は持たない
  - 論理削除した記録は行が残るため、外部キー制約では「削除済みの記録を参照する書き込み」を防げない。
    記録を親や参照先にする行（明細・紐付け・投薬実績、関連する症状・通院記録の列など）を書き込む文と、
    記録の保存と同じ batch に並べる文（明細の入れ直し・通知の完了・病院代など）は、事前の確認だけに頼らず、
    文の中で親・参照先が削除されていないことを確かめる。確認の後、書き込みの前に別の端末から削除された
    場合に、削除済みの記録にぶら下がった行が残らないようにするため
    （INSERT は `src/db/conditionalInsert.ts` の `insertWhere`、条件は `liveRowCondition` などを使う）
  - 記録の中身として持つ行（ごはん記録の明細 `feeding_record_items`、支出記録の関連する猫 `expense_record_cats`、
    メモのラベル `memo_record_labels`）と
    添付の写真（`media_assets` と R2 のオブジェクト）は消さずに残す。写真は削除済みの記録の分も保存容量に数える。
    猫に紐付く写真は、画面には出さないが、猫を参照できるユーザーなら URL で引き続き取得できる
  - ほかの記録との紐付け（症状・投薬・通院記録の相互の参照、通院記録と支出記録の `expense_record_hospital_visits`）と、
    記録に対する通知（症状の確認通知など）は、削除済みの記録を指したままにしないよう削除時に外す・削除する
  - 服薬予定（`medications`）を削除したときは、その投薬実績（`medication_doses`）も同じ削除日時で論理削除する
  - ごはん商品を削除するときは、論理削除したごはん記録の明細だけを物理削除してから商品を削除する
    （明細が商品を外部キーで参照しているため）。削除していない記録で使っている商品は、これまでどおり削除できない。
    メモのラベルを削除するときも、論理削除したメモの紐付けについて同じようにする
  - 猫を削除したとき（`src/infrastructure/cats/catRepository.ts`）と、掃除対象を削除したときは、
    削除済みの記録も含めて物理削除する

- 記録テーブル（論理削除と同じ 14 テーブル）の作成・編集・論理削除は、操作した人と日時を `record_change_logs`（`0064`）に
  1 行ずつ残す
  - 画面では、タイムラインと記録の一覧で、記録を作成・編集した人のアイコンを表示する（#529、
    `src/infrastructure/record-contributors`）。削除の行は使わず、ユーザーと接続・トークン（`user_id`・`mcp_client_id`・`api_token_id`）の組ごとに
    最初に操作した順で並べる。家から外れたユーザーのアイコン画像は見る権限がないため返さない。AI との接続の操作は、
    接続の名前・アプリのアイコンを `oauth_kv_entries` から、API の操作は、トークンの名前を `api_tokens` から求め、
    `mcp_client_id`・`api_token_id` そのものは画面に渡さない
  - 外部接続（AI との接続・API）では、`list_timeline`・`list_memos`・`list_medications` の記録に、作成・編集の履歴
    （`changeHistory`）を添える（#537）。保存した人の名前・AI のアプリの名前・API トークンの名前と日時、作成か編集か
    だけを返し、ユーザー・接続・トークンの ID とアイコン画像は返さない。削除の行は使わない
  - ハイライトの「家族の記録」では、作成の行から、記録を付けた人の数と記録の数を数える（#1164）。人ごとの件数は返さない
  - 記録の 1 回の保存につき 1 行で、編集した人を全員残す。`record_type`（`media_assets.record_type` と同じ単数形）と
    `record_id` で記録を指す。テーブルが複数あるため、記録への外部キーにはしない
  - 操作した人は `user_id` と `mcp_client_id`・`api_token_id`（`RecordActor`）で持つ。AI との接続（MCP）からの操作では、
    接続を許可したユーザーと接続（OAuth のクライアントの ID）の両方を、API からの操作では、トークンを発行した
    ユーザーとトークンの両方を残す。画面からの操作では `mcp_client_id`・`api_token_id` は NULL
  - `0064` より前に作られた記録に行はない（作成者が分からないため、後から埋めない）
  - 記録を書き込むクエリを追加するときは、`src/db/recordChangeLog.ts` の `insertRecordChangeLog` を同じ `db.batch` に
    並べ、書き込みと同じ条件を渡す。書き込みが断られたときに履歴だけが残らないようにするため。論理削除の後は
    `deleted_at IS NULL` が偽になるため、履歴の文を先に並べる
  - 症状の行は、状態（`symptoms.status`）が変わった保存でだけ、変わった後の状態を `symptom_status`（`0088`）に持つ
    （#1148）。作成したときの状態も入れ、状態の変わらない編集・削除・ほかの記録では NULL にする。変わったかは、更新の前の
    値と文の中で比べるため、履歴の文を先に並べる（`changedSymptomStatus`）。状態を書き換えるクエリを追加するときも同じにする
    - 読むときは `src/infrastructure/symptoms/queries.ts` の `listSymptomStatusChanges` を使う。`0088` より前の変化は
      わからないため、後から埋めない
    - 症状がある限り、状態の変化も要る。履歴を古い順に消すような整理をするときは、`symptom_status` のある行を残す
  - `record_change_logs` に列を足すときは、列を手で並べている文（`src/infrastructure/medications/medicationRepository.ts` の、
    投薬実績の履歴をまとめて残す文）にも足す
  - 服薬予定を削除したときは、同時に論理削除した投薬実績の分も行を残す。通院記録の保存に伴う病院代の支出の作成・更新・
    論理削除も、通院記録を保存した人の操作として残す
  - ほかの記録の削除に伴う紐付けの解除（症状・投薬・通院記録の相互の参照など）と、記録の写真の付け替えは行を残さない。
    写真は `media_assets.uploaded_by_user_id` がアップロードした人を持つ
  - 猫・掃除対象の削除で記録を物理削除するときは、その記録の行も同じ batch で消す（`deleteRecordChangeLogsOf`）。
    猫を削除しても残す支出記録の行は残す
  - ユーザーの物理削除は `user_id` の外部キーで防がれる。アカウントを削除しても、残る家の記録の履歴に名前を出すため、
    `users` の行は残す（「ユーザーと家」節の `users.deleted_at`）
  - 接続の解除では行を消さない。接続は `oauth_kv_entries` にあるため `mcp_client_id` は外部キーにしておらず、解除後も
    どの接続の操作だったかが残る。`mcp_client_id` は URL などでクライアントに渡さない
  - API トークンの削除でも行を消さない。`api_token_id` は、トークンを削除した後も残せるよう外部キーにしていない

- 日付のみを表す列（生年月日・お迎え日など時刻を持たない情報）は `text` 型で ISO8601 の日付文字列（`YYYY-MM-DD`）として保持する
  - 生年月日（`cats.birth_date`）は年のみ・年月のみの入力も受け付ける。その場合も未入力の月・日を 1月・1日で補完した `YYYY-MM-DD` で保持し、わかっている範囲は `cats.birth_date_precision`（`year`・`month`・`day`）で別に持つ。年齢・誕生日の判定は補完した日付をそのまま使い、表示やフォームの初期値だけが精度を参照する
- 発生日時・作成日時・更新日時など時刻を持つ列は `integer("...", { mode: "timestamp" })`（unix タイムスタンプ）で保持する

## ユーザーと家（`users`・`households`・`household_members`・`login_sessions`・`app_login_codes`）

- アプリの利用者（`users`）と、猫を飼っている「家」（`households`）を表す。家には 1 名以上のユーザー
  （`household_members`、`household_id` + `user_id` の複合主キー）と複数の猫（`cats.household_id`）が所属する
- ユーザーは所属する家の猫だけを参照・編集できる。画面の GraphQL・写真の配信などの経路・外部接続（AI との接続・API）の
  操作（`src/presentation/external-access/operations/`）は、いずれも `src/infrastructure/households/queries.ts` の
  `getCatForUser`・`listCatsForUser`・`accessibleCatIdsQuery` で絞り込む（GraphQL の認可の入口は
  `src/presentation/cats/graphqlAccess.ts` の `requireCat`・`requireWritableCat`）。AI との接続の操作はさらに、
  ユーザーが接続ごとに許可した範囲（`mcp_permissions`）で絞り込む
  - 猫に紐付くテーブル（記録・通知など）は `cat_id` 経由で家に紐付くため、家の列は持たない
  - 支出記録は猫ではなく家に属するため `expense_records.household_id` を持つ（「支出記録」の節を参照）
  - ごはん商品・ごはんプリセットも猫ではなく家に属するため `food_products.household_id`・
    `feeding_presets.household_id` を持つ（「ごはん記録」の節を参照）
  - メモのラベルも家に属するため `memo_labels.household_id` を持つ（「メモ」の節を参照）
  - Web Push の購読（`push_subscriptions.user_id`）は購読したユーザーを持ち、通知はその猫の家のメンバーの
    購読にだけ送る（`src/domain/push/targets.ts`）。ユーザーの導入前の購読（NULL）には送らない
  - 通知設定の「テスト通知を送る」は、ユーザー自身の購読へのテスト通知を `push_test_requests` に予約し、
    次のスケジュール実行で送って行を削除する（`src/infrastructure/push/sendTestPush.ts`）。予約は購読ごとに 1 件
    （`subscription_id` が一意）で、通知（`notifications`）は作らない
  - お知らせをメールでも受け取るユーザーは `email_subscriptions`（`user_id` が主キー）に行を持つ（「通知」の節を参照）
- ログインは Auth0 で行い、ID トークンの確認済みのメールアドレスだけを受け取る。メールアドレスは
  正規化して `users.email`（一意）に保存し、同じユーザーかどうかもこの値で判定する
  （`src/domain/auth/email.ts`・`src/infrastructure/auth/users.ts`）。メールアドレスは画面に
  表示せず、本人も変えられない（変更はお問い合わせで受け、`pnpm user:link-email` で設定する）
  - 初めてログインしたメールアドレスでは、ユーザーを新しく作る。名前はメールアドレスから作らず、
    既定の名前にする
  - 以前はメールアドレスを argon2id でハッシュにして `users.email_hash` に保存していた。#593 で `email` に移し、
    `email_hash` は削除した（`0086`、`docs/deploy.md` の「メールアドレスの保存への移行手順」）。移行の前からの
    ユーザーと、アカウントを削除したユーザーのために、`email` は NULL を許している
- アカウントを削除したユーザーは、記録の作成・編集の履歴に名前を残すため、行を消さずに `users.deleted_at` を入れる
  （`0084`、#941）。`email` は NULL にし、同じメールアドレスでログインすると別の新しいユーザーになる
  - 認証（セッション・API トークン・`getUserById`）、招待での参加、管理画面の一覧・権限の変更・メンバーの追加、
    運営からのお知らせの配布、運用スクリプトは、`deleted_at` が NULL のユーザーだけを対象にする。`users` を読む処理を
    足すときも、履歴の名前の表示を除いて同じ条件を付ける
  - 削除の処理は `src/infrastructure/account-deletion/accountDeletionRepository.ts`。自分だけの家はねこ・記録ごと、
    本人に属する行（セッション・通知・外部接続・お問い合わせなど）はすべて物理削除する。残る家の記録・写真・
    記録の履歴・記録の出力・使われた招待は残す。残る履歴がなければ、名前も `退会したユーザー` に置き換える
  - `users`・`households`・`cats` を参照するテーブルを足すときは、アカウントの削除で消すか残すかを決め、
    `src/testing/account-deletion/fixtures.ts` に行を足す（足すまで `deleteAccount.test.ts` が落ちる）
  - `users.deletion_id` は、削除 1 回ごとに発行する ID。同じ batch の後の文は、この ID が入っているときだけ動く
    （`household_invitations.acceptance_id` と同じ使い方）
- `users.role` はアプリ全体の権限（`admin`・`member`）。ユーザーが 1 件もないときに最初に
  ログインしたユーザーは `admin`
- `users.name`・`users.icon_media_asset_id` は本人がアカウント設定の「プロフィールを編集する」（`/settings/account/profile`）で変えられる。
  アイコン画像は同じ家のメンバーにも表示する（詳細は「画像・動画」の節）
- 家の中での権限は `household_members.role`（`owner`・`member`）で持つ。今はオーナーを 1 名で運用し、
  移譲は 2 人のロールを 1 つの UPDATE 文で入れ替える（`src/application/households/ownership.ts`）。
  将来オーナーを複数にできるよう、オーナーの人数はスキーマでは制限しない
- 家の名前の変更とメンバーを家から外す操作はオーナーだけができ、オーナーは家から抜けられない
  （`src/application/households/management.ts`）。オーナーかどうかの判定は UPDATE・DELETE の WHERE に
  含め、移譲と同時に操作されても元のオーナーの操作が通らないようにする
- 家の削除（#483）はオーナーだけができ、猫のいない家だけを削除できる（`removeAsOwner`）
  - 猫の記録は猫の削除に任せ、家の削除では扱わない。家に属する支出記録（論理削除したものと、その履歴・
    猫・通院記録との紐付けを含む）・ごはん商品・プリセット（明細を含む）・ごはんの時間・メモのラベル・家についての通知・
    招待・記録の出力・メンバーを、参照する側から順に 1 つの `db.batch` で物理削除する
  - オーナーであること・猫が 0 件であることは batch のすべての文の WHERE に含め、確認から削除までの間に
    猫が登録されたりオーナーを移譲されたりした場合は、どの文も行を消さない。オーナーの行が判定に使われるため、
    メンバーは家本体の直前に消し、家本体はメンバーと猫が残っていないことを条件に消す
  - ほかの家のごはん記録の明細から家のごはん商品が参照されていれば、外部キー制約で batch 全体が失敗する
  - ごはん商品・支出記録の画像（`media_assets` と R2）は、batch が成功してから削除する（#484）。R2 の削除は
    batch に含められないため、先に消すと、条件を満たさず家が残ったときに画像だけが消えてしまう。消す対象は、
    batch のごはん商品・支出記録の DELETE の `RETURNING` で返した ID と `record_type`（`food_product`・`expense`）で
    決め、共通のごはん商品の画像（`catalog_food_product`）やほかの家の画像は消さない
    （`deleteMediaAssetsByRecords`）。画像の削除に失敗しても家はもう消えているため、ログだけ残して成功として扱う
    （参照されない画像が残る）。記録の出力の zip も、batch の DELETE の `RETURNING` で返したオブジェクトキーで同じく後から消す
- 家への招待は `household_invitations` に保存する（`src/application/households/invitations.ts`）
  - 招待 URL（`/invitations/{トークン}`）のトークンそのものは保存せず、`login_sessions` と同じく SHA-256 の
    ハッシュ（`token_hash`）だけを持つ。そのため URL を表示できるのは発行したときだけ
  - 発行・無効化はオーナーだけができる。オーナーかどうかの判定は INSERT・DELETE の WHERE に含める。
    無効化は行の削除で、期限切れで未使用の行は同じ家で次に発行したときに削除する
  - 1 つの招待で参加できるのは 1 人だけ。参加したユーザーを `accepted_by_user_id` に残し、使用済みの行は
    削除しない。参加時は、未使用・期限内・まだメンバーでないことを WHERE に含めた UPDATE で招待を
    使用済みにし、同じ `db.batch` の INSERT で `household_members` の行を作る。UPDATE は参加の処理ごとに
    発行した ID（`acceptance_id`）を書き込み、INSERT はその ID の招待からだけ行を作るため、片方だけが
    反映されることはなく、同時に参加しても 1 人だけが通る。すでにメンバーのユーザーが開いても招待は
    使用済みにならない
  - `created_at` は秒単位のため、未使用の招待の一覧は同じ秒に発行したものを rowid（挿入順）で新しい順に並べる
- ログインセッションは `login_sessions`（`0090`）に、1 回のログインを 1 行で保存する。セッショントークンとリフレッシュトークンの
  SHA-256（`session_token_hash`・`refresh_token_hash`）を持ち、トークンそのものは Cookie にだけ持つ。ログアウトで行を
  削除し、リフレッシュトークンの期限が切れた行は、同じユーザーが次にログインしたときに削除する
  （`src/infrastructure/auth/sessions.ts`。有効期間などは [`docs/deploy.md`](../../docs/deploy.md) の「セッションの有効期限とログアウト」）
  - トークンを作り直すときは行を足さず、同じ行のハッシュと期限・`refreshed_at` を変える。`id` は変わらない
  - 新しい 2 つのトークンは、送られてきたリフレッシュトークンと、作り直すたびに変わる乱数（`refresh_salt`）から求める。
    同じリフレッシュトークンがもう一度送られてきたら、`previous_refresh_token_hash` で行を見つけ、同じ結果を返す。
    DB にはハッシュしかなく、前に返したトークンを読み出せないため
  - 前の `sessions` は使っていない。後の PR で消す（`docs/context/open-items.md`）
  - アカウント設定（`/settings/account`）の「ログイン中の端末」の一覧のため、ログインしたブラウザの
    User-Agent（`user_agent`、512 文字までに切り詰める）を保存する。生の値を保存し、表示するときに
    「iPhone・Safari」のような端末名に変換する（`src/domain/auth/deviceName.ts`）。送られてこなければ
    NULL で、「不明な端末」と表示する
  - スマホアプリのセッションでは、アプリを更新して User-Agent の版が変わると、`user_agent` も今のものに変える
    （GraphQL を使ったとき、`src/presentation/graphql/handler.ts`）。使われている版を知るため（#967）
  - 端末を指定してログアウトするときは、トークンのハッシュを画面に出さず、`id` で指す。削除は
    ユーザーの一致を WHERE に含め、別のユーザーのセッションは削除できない
  - スマホアプリのログインでも同じ `login_sessions` に作る（#965）。端末のブラウザからアプリへ渡す 1 回限りのコードは
    `app_login_codes`（`0083`）に、ハッシュ・PKCE の `code_challenge`・戻り先・期限（2 分）と一緒に保存する。交換するときは
    `DELETE ... RETURNING` で行を消してから期限などを確かめ、同時に送られても 1 回しか通らないようにする。使われないまま
    期限を過ぎた行は、次にコードを発行したときに消す
- `cats.household_id` は、家の導入（`0036`）より前から登録されていた猫を残すため nullable。
  NULL の猫はどのユーザーからも見えないため、`scripts/link-household.mts`（`pnpm household:link`）で
  家に紐付ける（`docs/deploy.md` 参照）

## 猫のプロフィール（`cats`）

- 避妊・去勢手術の状況は `neuter_status`（`intact`=未・`neutered`=済）で持ち、NULL は未設定（`0065`）。
  避妊（メス）と去勢（オス）は性別で決まるため列は分けず、表示するときに性別から呼び方を選ぶ
  （`src/domain/cats/labels.ts` の `NEUTER_TERM`）
- 毛色は、ベース色（`coat_color`）の 1 列で持ち、プリセット（`src/db/schema/cats.ts` の `CAT_COAT_COLORS`）
  から選ぶ。NULL は未設定（`0065`）。三毛・サビのように 2 色が混ざる毛色は、ベース色の `tortoiseshell`（黒と茶）・
  `blue_cream`（グレーとクリーム）で表す。柄（`coat_pattern`）・白い毛の割合（`coat_white`）の列は `0067` で削除した
- メモリー（思い出）へ移した日を `memorial_date`（`YYYY-MM-DD`、日本時間、nullable）で持つ（`0068`）。NULL ならメモリーへ移していない。
  旅立った猫を、記録を残したまま記録・通知の対象から外すためのもので、`src/domain/cats/memorial.ts` に規則をまとめる
  - メモリーへ移した猫の記録の追加・編集・削除、プロフィール・通知の設定の変更は、画面の GraphQL では
    `requireWritableCat`、MCP では `resolveWritableCat`・`resolveCatOperation` で断る。プロフィールの更新文
    （`updateForMember`・`markNeuteredForMember`）は WHERE でも `memorial_date IS NULL` を確かめる
  - 記録（論理削除と同じ記録テーブルのうち、猫に属する 13 テーブル）と掃除対象を書き込むリポジトリの文も、
    `src/db/conditionalInsert.ts` の `writableCatCondition`（記録の行は `writableRowCondition`）で
    `memorial_date IS NULL` を確かめる（#576）。確認の後、書き込みの前に別の家族が猫をメモリーへ移した場合に、
    移した直後の記録が追加・編集・削除されないようにするため。同じ batch に並べる履歴・明細・紐付けの解除・通知の完了・
    病院代の文にも同じ条件を付け、記録の文だけが断られてほかの文が通ることを防ぐ
    - 書き込めなかったときは、追加は ID の代わりに null、編集・削除は false を返す（見つからないときと同じ）。
      うんち・体重などの同じ形の記録の追加で null が返ると、画面の GraphQL（`requireWritableCat` と同じ）・MCP は
      メモリーへ移されたことを伝えるエラーを返す。編集・削除と、
      ほかの記録（関連する記録・服薬予定・家などの条件でも断られうるもの）の追加は、これまでの断られたときと同じ扱いにする
    - 家のメンバーであることは、今は記録の文の中では確かめない（画面・MCP の確認だけ。ごはん記録は猫が確認した
      時点の家にいることを確かめる）
  - メモリーへ移す文（`memorializeForMember`）と同じ batch で、その猫の未対応の通知を `dismissed` にし、すべてのユーザーの
    `mcp_permissions.writable_record_types`・`api_tokens.writable_record_types` からその猫のキーを `json_remove` で外す。記録できる猫がいなくなった家の
    ごはんの時間の通知も閉じる。メモリーから戻しても、閉じた通知・外した書き込みの許可は戻さない
  - 通知の生成はメモリーへ移した猫を対象にせず、家のごはんの時間の通知もメモリーへ移した猫だけの家には作らない
  - タイムラインは `memorial_date` の日に記念日のエントリ（`memorial`）を出し、それより後の記録・記念日を含めない
    （発生日時は naive UTC のため、日付の文字列で比べる）。記録の行そのものは残り、記録の種類ごとの一覧には表示する

## ごはん記録（`feeding_records`・`feeding_record_items`・`feeding_presets`・`feeding_preset_items`）

- `feeding_records.mode` は記録方法で、`strict`（厳格モード）と `approximate`（あいまいモード）を持つ。
  モードは記録単位で選び、1 回の食事の中で商品ごとにモードを混在させない
  - 厳格モードの明細は `given_amount_g`・`leftover_amount_g`・`estimated_intake_g`・`estimated_kcal`
    を持ち、`given_amount_level`・`leftover_level` は NULL
  - あいまいモードの明細は段階での量 `given_amount_level`（`less`・`normal`・`more`）と
    `leftover_level`（`none`・`little`・`most`）、「普通」にあたる基準量 `base_amount`（商品の単位）を持ち、
    量った量の `given_amount_g`・`leftover_amount_g` は NULL。`estimated_intake_g`・`estimated_kcal` は、
    基準量と記録の増減率（`feeding_records.given_amount_rate`・`leftover_rate`。%）から保存時に計算する
    （`src/domain/feeding-records/approximateAmounts.ts`）
  - 基準量は画面では必須だが、外部接続（MCP・API）では互換のため省略できる。基準量のない明細
    （基準量を持つ前の記録を含む）は推定値も NULL で、推定値のない明細を含む記録は合計・グラフの集計から除外する
- `feeding_presets.mode` も同様で、厳格モードのプリセットの明細は `given_amount_g`、
  あいまいモードのプリセットは `given_amount_rate`・`leftover_rate`、その明細は `given_amount_level`・`base_amount` を持つ
- ごはん商品（`food_products`）とプリセット（`feeding_presets`）は家（`household_id`）に属し、その家の
  猫で共通のため `cat_id` を持たない
  - 商品・プリセットは登録時に選んだ家に属し、登録後に家は変えない。一覧は所属する家ごとにまとめて表示し、
    参照・編集・削除はその家のメンバーだけができる（`src/infrastructure/food-products/queries.ts`・
    `src/infrastructure/feeding-presets/queries.ts`）
  - プリセットの明細の商品は、プリセットと同じ家の商品に限る。ごはん記録の明細の商品は、猫の家の商品に限る
    （`src/application/feeding-presets/mutations.ts`・`src/application/feeding-records/mutations.ts`）
  - 猫を飼う家（`cats.household_id`）は登録後は変えられないため、ごはん記録の明細の商品は常に猫の家の商品になる
  - 商品画像（`media_assets`、`record_type = "food_product"`）は、商品の家のメンバーだけが参照できる
    （`src/application/media/access.ts`）
  - `household_id` は、家に紐付けられなかった導入前の商品・プリセットを残すため nullable（`0040` では
    紐付けない）。NULL の商品・プリセットはどのユーザーからも見えないため、`scripts/link-household.mts`
    （`pnpm household:link`）で家に紐付ける
  - 家ごとの一覧用に `(household_id, created_at)` のインデックスを設定する
- もう使わないごはん商品は、家のメンバーが保管庫へ移せる（`food_products.archived_at`、#909・`0081`）。NULL は保管庫にない商品
  - 保管庫の商品は、一覧・ごはん記録とプリセットの選択肢・外部接続の `list_food_products` に出さない
    （`src/infrastructure/food-products/queries.ts`）。過去のごはん記録・グラフ・CSV には、これまでどおり出す
  - 保管庫から戻すまで、画像も含めて編集・削除できない。書き換えの文の中でも `archived_at IS NULL` を確かめる
  - ごはん記録には新しく選べないが、記録がもともと使っている商品は、その記録の編集で残せる
  - プリセットに使われている商品は保管庫へ移せず、保管庫の商品はプリセットに使えない（プリセットから選んだときに、
    選べない商品が入力されないようにするため）。確認の後に同時に変えられても崩れないよう、どちらも書き込みの文の中で確かめる
  - 共通のごはん商品の追加元（`catalog_food_product_id`）は残すため、保管庫にあるあいだも同じ商品を重ねて追加できない。
    検索結果では「追加済み」の代わりに「保管庫から戻す」を出す
- ごはん商品はメーカー名（`manufacturer`）・種類（`texture_type`、`dry`・`wet`・`soup`）・対象の猫
  （`life_stages`）・対象の猫種（`target_breed`）を持つ（`0046`）。共通のごはん商品（次の節）を検索で
  絞り込める形で持つ
  - `life_stages` は `kitten`・`adult`・`senior`・`care`（療養）の JSON 配列で、複数を選べる。空配列は未設定。
    `src/db/schema/food-products.ts` の `FOOD_PRODUCT_LIFE_STAGES` の順に並べて保存し、検索では `json_each` で絞り込む
  - `target_breed` は `cats.breed` と同じく猫種の候補（`src/domain/cats/breeds.ts`）から選ぶか自由に入力し、
    NULL はすべての猫種向けを表す。`manufacturer` も NULL は未入力
- ごはん商品は量の単位（`amount_unit`、`g`・`ml`、#672・`0071`）を持つ。スープ・ミルクなどの液体を ml で
  登録できるようにするためのもので、単位を追加する前の商品は `g`
  - `ml` の商品は、カロリー（`kcal_per_100g`）を 100ml あたり、内容量（`package_amount_g`）を ml で持つ。
    列名を変えると既存のコード・MCP の引数がすべて変わるため、列名は `g` のままにし、値は商品の単位で持つ
  - ごはん記録・プリセットの明細の量（`given_amount_g`・`leftover_amount_g`・`estimated_intake_g`）も、
    列名は `g` のまま商品の単位で持つ。推定カロリーは「量 × 100 単位あたりのカロリー ÷ 100」で、単位によらず同じ式で求める
  - 明細には単位を写さず、表示するときに商品の単位を読む。g と ml は商品の性質で、変えるのは登録の誤りを
    直すときのため、過去の記録の量も直した単位で表示する（推定カロリーは保存した値のまま変わらない）
  - 1 回の食事・1 日の合計は、g の商品を「食べた量」、ml の商品を「飲んだ量」として単位ごとに分けて足す
    （`src/domain/feeding-records/calculations.ts`）。g と ml は足さない

## 共通のごはん商品（`catalog_food_products`）

- どの家のユーザーも、ごはん商品を登録するときに検索して家に追加できる商品（#283、`0047`）。家に属さず、
  管理画面（`packages/admin`）が登録・編集・削除する。列は `food_products` から `household_id` を除き、
  内容量の候補（`package_sizes`）と検索キーワード（`search_keywords`）を足したもの
  - `users.role` が `admin` のユーザーは、AI との接続（MCP）からも検索・登録・編集できる（#363、
    `src/presentation/external-access/operations/catalogFoodProducts.ts`）。接続に許可した操作（`mcp_permissions.catalog_operations`）
    だけを行え、権限はツールが呼ばれるたびに DB で確かめる。商品の削除と、画像だけの削除は
    管理画面だけで行う
  - 内容量は管理画面と同じく、`package_amount_g`・`package_unit` に先頭の候補を、`package_sizes` に先頭を含む
    すべての候補を書く（`src/application/catalog-food-products/mutations.ts`）。入力の規則は管理画面の
    `packages/admin/src/catalog/form.ts` と `src/domain/catalog-food-products/schema.ts` で揃える
- 家に追加するときは、内容を写した `food_products` の行を作る（`src/application/catalog-food-products/mutations.ts`）。
  追加した商品は手動で登録した商品と同じく家ごとに自由に編集でき、共通のごはん商品の変更・削除は反映しない
  - 追加は、共通のごはん商品と追加先の家のメンバーの行を結合した `INSERT ... SELECT` の 1 文で行い、
    判定と追加の間に家から外された場合や商品が削除された場合は追加しない
  - `food_products.catalog_food_product_id` に追加元を残し、検索結果で「追加済み」を表示する。手動で登録した
    商品は NULL。同じ家に同じ共通のごはん商品を 2 回追加しないよう `(household_id, catalog_food_product_id)` に
    一意インデックスを設定し、追加の INSERT は衝突したら何もしない（古い画面や同時の追加は、追加済みとして扱う）。管理画面で共通のごはん商品を削除したときは、外部キーの `ON DELETE SET NULL` で NULL になり、
    家の商品は残る（drizzle-kit は `ALTER TABLE ... ADD` の `ON DELETE` を出力しないため、`0047` に手で追記した）
- 検索は商品名・メーカー名・検索キーワードのキーワード（空白で区切ったすべての語を、どれかの項目に含む）と、
  メーカー名・種類・区分・対象の猫（`json_each`）・対象の猫種で絞り込む。LIKE に渡す入力の `%`・`_` は
  エスケープする（`src/infrastructure/catalog-food-products/queries.ts`）
  - 検索キーワード（`search_keywords`、#366・`0056`）は、商品名・メーカー名とは別の呼び方（「CIAO ちゅ〜る」に
    対する「ちゅーる」など）を持つ文字列の JSON 配列。空配列は未設定。どれかのキーワードに語が部分一致すれば
    よく、`json_each` の各要素に LIKE をかける（JSON の文字列そのものに LIKE をかけると、区切りの `","` にも
    一致するため）
  - 管理画面では 1 行 1 語で入力する。前後の空白を除き、空の語と重複した語は保存しない（20 件・1 語 50 文字まで）。
    規則は `packages/admin/src/catalog/form.ts` と `src/domain/catalog-food-products/schema.ts` で揃える
  - 家に追加するときには写さない（`food_products` は検索の対象ではないため）
- 画像は `media_assets`（`record_type = "catalog_food_product"`・`cat_id` と `uploaded_by_user_id` は NULL）に
  1 枚だけ持つ。管理画面はブラウザで縮小した画像（長辺 800px 以下・メタデータのない JPEG であることをサーバーでも
  確かめる）だけを保存し、サムネイルは作らない（`thumbnail_object_key` は NULL）
  - ログイン中のユーザーなら誰でも参照できるが、メインアプリからは削除できない（`src/application/media/access.ts`）。
    メインアプリから添付先として選べないよう、`MEDIA_RECORD_TYPES` には含めない
  - 家に追加するときは、R2 から元データを読み出して通常のアップロードと同じ経路（`storeMediaAsset`）で
    家の商品の画像として保存し直す。家の商品の画像の差し替え・削除で共通のごはん商品の画像を消さないよう、
    R2 のオブジェクトは共有しない。保存できなかったときも商品は追加する
- 量の単位（`amount_unit`、#672・`0071`）は家のごはん商品と同じ意味で、カロリーと内容量の候補はどれもこの単位で持つ。
  家に追加するときに `food_products.amount_unit` へ写す
- 内容量は、容量違いの商品を 1 つにまとめるため複数の候補を持てる（#346、`0050`）。`package_sizes` に
  `{ amountG, unit }` の JSON 配列で、管理画面で並べた順に保存する（1〜10 件・同じ g と単位の組み合わせは重複させない）
  - 家に追加するときに候補から 1 つ選び、`food_products.package_amount_g`・`package_unit` に写す。追加の
    `INSERT ... SELECT` の中で、選んだ値（g と単位）がその時点の候補にあるかを `json_each` で確かめ、なければ
    追加しない（画面を開いてから候補が編集されたときに、候補にない内容量を追加しない）
  - 同じ家には、別の内容量を選んでも同じ共通のごはん商品を 1 件だけ追加する（上の一意インデックスのまま）
  - `package_amount_g`・`package_unit` は、`package_sizes` を追加する前のコードのために残し、管理画面は先頭の
    候補を書き続ける（後で削除する）。`0050` を適用してから管理画面をデプロイするまでの間は、古い管理画面が
    `package_amount_g`・`package_unit` だけを登録・更新する（`package_sizes` は空か、`0050` で埋めた値のまま残る）。
    その更新も反映するため、読む側は先頭の候補を `package_amount_g`・`package_unit` から取り、`package_sizes` からは
    2 件目以降だけを使う（`src/domain/catalog-food-products/packageSizes.ts`）
- 検索結果の並び順のため `(manufacturer, name)` のインデックスを設定する
- 共通のごはん商品のリクエスト（`catalog_food_product_requests`、#355・`0059`）は、#805 でお問い合わせ（`inquiries`）に
  まとめ、`0077` でテーブルを削除した。検索して見つからなかった条件は、お問い合わせの本文にして送ってもらう
  （`src/domain/catalog-food-products/catalogRequest.ts`）。同時に、完了の通知（`catalog_request_completed`）も削除した

## 支出記録（`expense_records`・`expense_record_cats`・`expense_record_hospital_visits`）

- 病院代・ごはん・猫砂などの支出を家計簿として月ごとに集計するためのテーブル（`38`）
- 支出は家（`expense_records.household_id`）に属し、その家の猫で共通のため、`expense_records` は
  「共通カラム規約」の例外として `cat_id` を持たない。関連する猫は `expense_record_cats`
  （`expense_record_id` + `cat_id` の複合主キー）で多対多に紐付ける
  - 支出記録の一覧・グラフは、表示中の猫の家の支出を表示する。記録したページの猫の家を支出の家にする。
    保存するときは、受け取った家のメンバーかを確かめる（`src/presentation/expenses/graphql.ts`）
  - 関連する猫・病院代として紐付ける通院記録は、支出と同じ家の猫のものに限る
  - 猫を飼う家は登録後は変えられないため、紐付けた猫・通院記録が支出と別の家のものになることはない
  - 支出の添付（`media_assets`、`record_type = "expense"`）は、支出の家のメンバーだけが参照できる
    （`src/application/media/access.ts`）
  - `household_id` は、家に紐付けられなかった導入前の支出記録を残すため nullable（`0039` で、関連する猫の家、
    家が 1 つだけならその家に紐付けた）。NULL の支出記録はどのユーザーからも見えないため、
    `scripts/link-household.mts`（`pnpm household:link`）で家に紐付ける
  - 猫のタイムライン（`14`）と一覧の「{猫名}のみ」の絞り込みは、この中間テーブル経由で解決する
  - 紐付けが 0 件の支出記録も「どの猫にも紐付かない共通の支出」として許容する。猫を削除したときは
    中間テーブルの行だけを削除し、支出記録自体は残す（`src/infrastructure/cats/catDeletion.ts`）
- `spent_at` は支出日。フォームの入力は日付のみで、時刻は `00:00`（UTC）として保存する
- 病院代としての通院記録との紐付けは `expense_record_hospital_visits`（`expense_record_id` +
  `hospital_visit_id` の複合主キー）で持つ。一度の通院で複数の猫を診てもらい、まとめて支払うことが
  あるため、1 件の支出に複数の通院記録を紐付けられる
  - 通院記録の「病院代」は 1 つの金額しか持たないため、同じ通院記録に複数の支出が紐付かないよう
    `hospital_visit_id` に一意インデックスを設定する
  - 通院記録を紐付けられるのはカテゴリ「病院」の支出で、支出日と同じ日の通院記録に限る。
    カテゴリを「病院」以外にしたときは紐付けを外す。紐付けた通院記録の猫は `expense_record_cats` にも追加する
  - 通院記録・支出記録のどちらを（論理）削除するときも、この中間テーブルの行だけを削除し、相手の記録は残す
  - 通院記録と病院代の作成・更新・削除は、同じ `db.batch` にまとめる
  - 複数の通院記録で共有している支出は、通院記録の病院代を空にしても支出記録を削除せずその通院記録との
    紐付けだけを外し、受診日を変えても支出日を変えない（`src/infrastructure/expenses/hospitalVisitExpense.ts`）
- 家ごとの月別検索用に `(household_id, spent_at)` のインデックスを設定する

## 服薬予定と服薬歴（`medications`）

- 服薬予定の一覧は、服用中のものと、折りたたんで表示する「服薬歴」に分ける（`src/domain/medications/history.ts`）
- 次のどちらかに当てはまるものを服薬歴にする
  - 終了予定日（`end_date`）を過ぎたもの（自動）。終了予定日の当日はまだ服用中として扱い、「今日」は JST で判定する
  - 「服薬歴に移す」で手動で移したもの。移した日時を `archived_at`（`0051`）に持ち、「服薬予定に戻す」で null に戻す
- 終了予定日を過ぎたものは `archived_at` を null にしても服薬歴のままになるため、服薬予定に戻すには終了予定日を変更する

## メモ（`memo_records`・`memo_labels`・`memo_record_labels`）

- メモを分類するラベル（`memo_labels`、`0073`）は、ごはん商品・プリセットと同じく家（`household_id`）に属し、その家の
  どの猫のメモにも使い回せる。猫を飼う家は登録後は変えられないため、メモとラベルの家が食い違うことはない
  - 名前は家の中で一意（`household_id` + `name` の一意インデックス）
  - 家のメンバーなら誰でも追加・編集・削除できる。所属は書き込みの文の中でも確かめる
- メモとラベルは `memo_record_labels`（`memo_record_id` + `memo_label_id` の複合主キー）で多対多に紐付ける
  - メモの保存では、紐付けをすべて消してから入れ直す文を、メモの文・履歴の文と同じ batch に並べ、同じ条件を付ける。
    紐付けは、猫の家のラベルだけを `memo_labels` から選んで挿入する
  - 画面のフォームは、既存のラベルを ID と名前で、新しく入力したラベルを名前だけで送る。既存のラベルは ID で付けるため、
    フォームを開いた後に名前が変わってもそのラベルのままになる。家にないラベル（新しく入力したラベルと、フォームを開いた後に
    削除されたラベル）は、メモの保存と同じ batch で先に作る（メモを保存できなければ作らない）。
    外部接続の操作は ID で指定し、家にあるラベルだけを付けられる
  - メモを論理削除しても紐付けは消さずに残す。猫を削除するときは、メモより先に紐付けを物理削除し、ラベルは残す
- ラベルは、削除していないメモに付いていないときだけ削除できる（#687）。付いていないことは、削除の文の WHERE でも確かめる。
  論理削除したメモの紐付けは、外部キー制約で削除できなくならないよう、同じ batch で先に物理削除する

## 猫の番号とハイライトのキャッシュ（`cat_revisions`・`cat_highlight_caches`）

`0089` で追加した（#1165）。しくみと決めたことは [`docs/context/highlights.md`](../../docs/context/highlights.md) の「キャッシュ」にある。

- `cat_revisions` は、猫のハイライトのもとになるもの（猫・記録・設定など）が変わるたびに増える番号。1 匹に 1 行で、行がなければ
  0 とみなす。アプリからは書き込まず、`cat_revisions_on_*` のトリガーだけが増やす
- `cat_highlight_caches` は、求めたハイライト（JSON）を 1 匹に 1 行残す。もとの記録からいつでも求め直せるため、行が消えてもよい
- どちらも、猫を削除すると外部キーの `CASCADE` で消える。猫の削除の途中（支出との紐付けを外したときなど）でもトリガーが行を作るため、
  猫より先に消すのではなく、猫と一緒に消す
- 記録の書き込みは、`record_change_logs` に足した行のトリガーが拾う。支出は、関連する猫と、病院代をひもづけた通院の猫の番号を増やす
- トリガーは drizzle-kit が管理しないため、マイグレーションに手で書く。本文に `CASE … END` を使わない（マイグレーションを文に
  分けるときに、`BEGIN … END` の終わりと取り違えられることがある）
- **トリガーに関わるテーブルを作り直すとき**は、同じマイグレーションの中で、先に `DROP TRIGGER` し、作り直した後にトリガーも作り直す
  - トリガーの付いたテーブルを `DROP TABLE` すると、トリガーも何も言わずに消える。`src/infrastructure/highlights/catRevisions.test.ts` が落ちて気づける
  - 別のトリガーの本文に出てくるテーブル（`cats`・記録のテーブルなど）を `DROP TABLE` すると、続く `ALTER TABLE … RENAME` が
    「error in trigger …: no such table」で失敗する

## 記録の出力（`record_exports`）

- 家の記録を種類ごとの CSV にし、写真・動画とあわせて zip にまとめたもの（#286、`0070`、`src/application/record-exports`）。
  家の設定の「記録の出力」（`/settings/households/[householdId]/record-exports`）で、家のメンバーが記録の種類と
  写真・動画を含めるかを選んで依頼する。家に属し、家のメンバーなら誰でも一覧・ダウンロード・削除できる
- 依頼すると `pending` の行を作り、出力の ID でバッチ（Cloudflare Workflows の `RecordExportWorkflow`、
  `src/workflows/recordExport.ts`）を起動する。バッチは `processing` にしてから zip を作り、R2 の
  `record_exports/{ID}.zip`（`object_key`）に置いて `completed` にする。作れなければ `failed` にし、理由を
  `failure_reason`（`too_large`・`error`）に持つ
  - Workflow をバインドしていない環境（開発サーバーの `getPlatformProxy`・Worker Previews）では、リクエストの後
    （`after()`）に同じ処理を実行する。Worker Previews では `waitUntil` の時間の上限があるため、大きな出力は終わらないことがある
  - 処理中（`pending`・`processing`）の出力は家ごとに 1 件だけ。`household_id` の部分一意インデックス
    （`status IN ('pending', 'processing')`）と、依頼の INSERT ... SELECT の WHERE（家のメンバーであること・処理中の
    出力がないこと）で守る
  - 処理中のまま 1 時間（`RECORD_EXPORT_STALE_AFTER_MS`）を過ぎた出力は、バッチが止まったものとして画面では失敗と
    表示し、削除できる。次に依頼したときに、同じ batch で `failed` にしてから新しい行を作る
  - バッチは `processing` の行だけを `completed` にする。書き出している間に出力（家の削除を含む）が削除されたときは、
    置いた zip を消す。Workflow のやり直しで呼ばれても、完了・失敗した出力は作り直さない
- 出力するのは家のすべての猫（メモリーへ移した猫も含む）の、削除していない記録（`deleted_at IS NULL`）。支出は家の
  支出記録。写真・動画は、削除していない記録に添付したものだけを `photos/{CSV の名前}/{記録の ID}-{順番}.{拡張子}` に入れ、
  CSV の「写真・動画」の列にそのパスを書く
- `record_types` は出力する記録の種類（`RECORD_EXPORT_TYPES`）の JSON 配列で、`RECORD_EXPORT_TYPES` の順に並べて保存する
- zip は client-zip で圧縮せずに作り、R2 のマルチパートアップロード（8 MiB ずつ）で少しずつ書き出す。4 GiB を超えるときは
  client-zip が ZIP64 にする。R2 のパートの数の上限（10,000）で、zip は約 78 GiB までしか置けないため、写真・動画の
  `size_bytes` から client-zip の `predictLength` で求めた大きさがこれを超えるときは、作らずに `too_large` にする。
  zip は家のメディアの保存容量には数えない
- 行の削除では、行を消してから R2 の zip を消す（消せなくても削除は成功として扱う）。処理中の出力は削除できない
- 自動では削除しない（一覧には新しい 50 件だけを表示する）

## お問い合わせ（`inquiries`・`inquiry_messages`）

- ログイン中のユーザーが運営に送るお問い合わせ（#689、`0075`）。`inquiries` が 1 つの話題の会話のまとまりで、
  ユーザーが送ったメッセージと運営の返信を `inquiry_messages` に送った順に持つ。最初のメッセージがお問い合わせの内容になる
  （`src/application/inquiries`）
  - 本人と結び付けるため `inquiries.user_id` を持ち、メールアドレスなどの連絡先は持たない
  - メッセージの `sender` は、ユーザーなら `user`、管理画面（`packages/admin`）から返信した運営なら `admin`。
    管理画面は Cloudflare Access で守り、アプリのユーザーではないため、どの管理者が返信したかは残さない
- 一覧で「返信待ち」（最後のメッセージをユーザーが送った）を見分け、新しい順に並べるため、最後のメッセージを送った側
  （`last_message_sender`）と日時（`last_message_at`）を `inquiries` に持つ。メッセージの INSERT と同じ batch で更新し、
  `last_message_at` は追加したメッセージの `created_at` に揃える
  - 書き込みの順は D1 が batch ごとに並べるため、ユーザーの続きと運営の返信が同時に送られても、`last_message_sender` は
    後から書き込んだメッセージの側になる
- メッセージは 2000 文字まで。1 人のユーザーの返信待ちのお問い合わせは 10 件まで（新しいお問い合わせだけを数え、
  返信待ちのお問い合わせへの続きと、解決済み・クローズにしたお問い合わせは数えない）。上限は、別のお問い合わせが同時に送られても超えないよう、`inquiries` の
  INSERT ... SELECT の条件で数える
  - 続きのメッセージは、お問い合わせがそのユーザーのものであることを INSERT ... SELECT・UPDATE の条件で確かめる
- 同じ日時のメッセージは rowid の順（送った順）に並べる
- 運営が返信すると、お問い合わせたユーザーへの通知（`notifications.user_id`、`inquiry_replied`、`reference_id` は
  `inquiries.id`）を作る。本文は返信の先頭 100 文字、URL は会話のページ（`/contact/{ID}`）で、重複を防ぐキーは返信の
  メッセージごと（`inquiry_replied:{メッセージの ID}`）。文言・URL・キーは管理画面とメインアプリ
  （`src/domain/inquiries/inquiryNotification.ts`）で揃える
  - ユーザーが続きを送ったら、そのお問い合わせへの返信の未対応の通知（`pending`・`snoozed`）を、メッセージの INSERT と
    同じ batch で完了にする（メッセージを追加できたときだけ）
- お問い合わせは、お問い合わせたユーザーと運営（管理画面）のどちらも、解決済み（`resolved`）・クローズ（`closed`）に
  して会話を終えられる（#796、`0078`）。状態は `inquiries.status`（やりとりを続けているあいだは `open`）に持ち、終えた日時
  （`closed_at`）と終えた側（`closed_by`、メッセージの `sender` と同じ値）を同じ UPDATE で入れる。`open` のあいだは
  `closed_at`・`closed_by` はどちらも NULL で、終えた後はどちらも NULL でない
  - 終えたお問い合わせは `open` に戻さない。ユーザーの続きも運営の返信も送れない。送る文（メッセージの INSERT ... SELECT と、
    同じ batch の最後のメッセージ・通知の更新）と終える UPDATE は、どちらも `status = 'open'` を条件にするため、同時に
    行われたときは D1 で先に書き込んだほうが通る
  - 返信待ちの上限は、やりとりを続けている（`open`）お問い合わせだけを数える
  - ユーザーが終えたときは、そのお問い合わせへの返信の未対応の通知を、終える UPDATE と同じ batch で完了にする
    （`open` のときだけ。送り直しでは後から届いた通知を完了にしない）。運営が終えたときは、ユーザーがまだ読んでいない
    返信の通知を残す。終えたことは通知しない
  - 運営が終える前に送った返信の送り直し（同じ ID・同じ本文）は、終えた後も追加済みとして扱い、通知などは変えない
- お問い合わせ・メッセージの削除は持たない

## 運営からのお知らせ（`announcements`）

- 規約の変更・新機能・メンテナンスの予告などを、管理画面（`packages/admin`）からすべてのユーザーに送るお知らせ（#806、`0080`）。
  タイトル（`title`）と本文（`body`、プレーンテキスト）、プッシュ通知・メールでも送るか（`sends_push`・`sends_email`）を持つ。
  行があるお知らせはすべて送ったもので、下書き・予約・編集・取り消しは持たない
- 送るときに、そのときのすべてのユーザーへの通知（`notifications.user_id`、`announcement`、`reference_id` は `announcements.id`）を、
  お知らせの INSERT と同じ batch の `INSERT ... SELECT` で作る（`packages/admin/src/db/announcements.ts`）。送った後に登録した
  ユーザーには届かない。重複を防ぐキーはお知らせとユーザーごと（`announcement:{お知らせの ID}:{ユーザーの ID}`）、
  URL は詳細のページ（`/announcements/{ID}`、`src/app/announcements/[announcementId]/page.tsx`）
- 詳細のページは、ログインしていれば誰でも読める。通知のほかに開く導線は持たない
- `sends_push`・`sends_email` が偽のお知らせの通知は、プッシュ・メールで送る通知を読む条件で除く
  （`src/infrastructure/announcements/channels.ts`）。真のときも、届くのはユーザーが端末の通知・メールでの通知を
  オンにしているときだけ

## 画像・動画（`media_assets`）

- 画像・動画は個別の記録テーブルにカラムを持たせず、`media_assets` テーブルで一元管理する
- `recordType`（例: `"poop_record"`）+ `recordId` の polymorphic な組で対象レコードに紐付ける。使える `recordType` は `src/domain/media/recordTypes.ts` で管理する
- `catId` は猫に紐付かないメディア（ごはん商品画像など）を許容するため nullable
- 書き込み実装済み（`docs/plans/18_media_upload_foundation.md`）。R2 との連携・行の作成・削除は `src/infrastructure/media/storage.ts` に集約し、アップロードの経路・各記録の削除はこれを通して操作する
  - `objectKey`・`thumbnailObjectKey`：R2 のオブジェクトキー（`{recordType}/{recordId}/{assetId}` と `...{assetId}.thumb.webp`。サムネイルは後から作るため、作り終えるまで `thumbnailObjectKey` は NULL。フォームから先にアップロードした下書きは `pending/{assetId}` で、記録に紐付けた後もキーは変えない）
  - `mimeType`：先頭バイトで判定した形式（`Content-Type` ヘッダは信用しない）
  - `sizeBytes`・`thumbnailSizeBytes`：容量集計用。保存容量の上限判定は両者の `SUM` で行う
  - `thumbnailAttempts`（`0085`）：サムネイルを作る待ち行列。0〜4 は作るのを待っているもので、値は失敗した回数。5 は諦めたもの
    （元の画像を表示する）。NULL は、作り終えたものと、作らないもの（共通のごはん商品の画像・この列を足す前の行）。
    定期実行は、NULL でない行だけの部分インデックスで探す（`src/application/media/thumbnails.ts`）
  - サムネイルのキーは元のキーから決まる。作っている間に削除された画像のファイルを残さないよう、削除するときは
    `thumbnailObjectKey` が NULL でも、決まったキーをすべて消す（`mediaObjectKeysOf`）
  - `width`・`height`：画像本体、または動画サムネイルの寸法（EXIF の回転を適用後）
  - `sortOrder`：同一レコード内の表示順
  - `(record_type, record_id)` にインデックス
- 記録フォームでは、ファイルを選んだ時点で `POST /api/media/uploads` が記録に紐付かない下書き（`recordType = "pending"`・`recordId` は自身の ID・`catId` は null）として保存する。フォームの保存時は asset ID だけを送り、各記録の保存アクションが `syncRecordMedia`（`src/application/media/attach.ts`）で下書きの紐付け・外された添付の削除・表示順の振り直しを行う
  - 紐付かないまま 24 時間を過ぎた下書きは、次回以降のアップロード時に削除する（下書きも保存容量に数える）
  - 下書きにはアップロードしたユーザー（`uploaded_by_user_id`）を保存し、本人だけが取得・削除・記録への紐付けをできる（`src/application/media/access.ts`・`attach.ts`）。asset ID を知っていても、別のユーザーの下書きは扱えない
- 記録の削除は論理削除のため、記録に添付した写真・動画（R2 のオブジェクトと行）は削除せずに残す（「共通カラム規約」の論理削除を参照）。
  削除済みの記録には、アップロード・紐付けの確認（`resolveMediaRecordOwner`）で記録が見つからないため新しく添付できない。
  残した写真は画面に表示しないが、猫に紐付く写真は猫を参照できるユーザーなら asset の URL で取得できる（支出の写真は取得できない）。
  ごはん商品の画像など、記録以外の対象を削除するときは、対象より先に `deleteMediaAssetsByRecord(recordType, recordId)` を呼んで
  R2 のオブジェクトと行をまとめて削除する
- `cats.profile_media_asset_id` はプロフィール画像として使う `media_assets` 行（`recordType = "cat_profile"`・`recordId` と `catId` は猫の ID）への参照（nullable）。猫の編集画面でブラウザ側で正方形に切り抜いた画像を下書きとしてアップロードし、保存時に付け替える（`src/infrastructure/cats/applyProfileImage.ts`）。下書きの紐付けと猫の参照の更新は同じ `db.batch` で行い、差し替え・削除時はその時点で猫が参照していない古い画像だけを削除する（同時に別のリクエストが設定した画像を消さないため）。`cats` ⇄ `media_assets` が互いを参照するため、メディアの削除時は先に参照を外す（`src/infrastructure/cats/profileImage.ts`）
- `users.icon_media_asset_id` はアイコン画像として使う `media_assets` 行（`recordType = "user_icon"`・`recordId` はユーザーの ID・`catId` は null）への参照（nullable）。猫のプロフィール画像と同じく、切り抜いた画像を下書きとしてアップロードし、アカウント設定でプロフィールを保存するときに同じ `db.batch` で付け替え、ユーザーが参照していない古い画像だけを削除する（`src/infrastructure/users/applyUserIcon.ts`）。`users` ⇄ `media_assets` が互いを参照するため、メディアの削除時は先に参照を外す（`src/infrastructure/users/iconImage.ts`）
  - `user_icon` は記録への添付ではないため `MEDIA_RECORD_TYPES` に含めず、`POST /api/media` から直接アップロードさせない
  - 参照できるのは本人と同じ家のメンバー、削除できるのは本人だけ（`src/application/media/access.ts`）

## 通知（`notifications`・`notification_settings`・`notification_preferences`・`email_subscriptions`・`email_deliveries`・`email_sends`）

- `28` で追加した、通知条件の判定結果を保持するテーブル群
- `notifications` は、猫についての通知では `cat_id`、家についての通知（猫を問わないもの）では `household_id`、
  ユーザーについての通知（本人だけに届けるもの）では `user_id` を持ち、どれか 1 つだけを必ず持つ
  （CHECK 制約 `notifications_target_check`）
  - ユーザーについての通知は、お問い合わせへの運営の返信（`inquiry_replied`、「お問い合わせ」の節を参照）と、
    運営からのお知らせ（`announcement`、「運営からのお知らせ」の節を参照）。
    `0077` までは、共通のごはん商品のリクエストの完了（`catalog_request_completed`）もあった
  - 一覧・操作は、ユーザーの家の猫の通知と、ユーザーが所属する家の通知、ユーザー本人宛ての通知に限る
    （`src/infrastructure/notifications/access.ts`）。通知センターで猫を選んで絞り込んだときは、家・ユーザーについての
    通知は表示しない
  - Push は、猫についての通知はその猫の家のメンバー、家についての通知はその家のメンバー、ユーザーについての通知は
    そのユーザー本人の購読にだけ送る（`src/domain/push/targets.ts`）
  - メール（#717）の宛先も同じ規則で、`email_subscriptions` に行があるユーザーにだけ送る。オンにしたら行を作り、
    オフにしたときと、メールの配信停止の URL（`/unsubscribe/<トークン>`、#916）から止めたときに消す。URL のトークンは
    署名した JWT で、DB には保存しない。宛先は `users.email` で、`email_subscriptions` には持たない。`test_requested_at` は
    予約されたテストメールで、送る前に NULL に戻す
    - 送った通知は `email_deliveries`（`notification_id` + `user_id` の複合主キー）に残す。スケジュール実行が重なっても
      二重に送らないよう、行は送る前に `INSERT ... SELECT ... ON CONFLICT DO NOTHING` で作って確保し、
      Email Service が受け付けなかったときに消して次の実行で送り直す。行を作れた実行だけが送る。確保と、下の
      `email_sends` の枠を取ることは 1 つの batch にして、途中で失敗したら通知を未送信のまま残す
    - 送るのは、メールをオンにした後、24 時間以内に未対応になった通知だけ（延期した通知は期日が来たときに未対応になる）。
      古い通知をいつまでも送り直さないようにするため、`notifications.pushed_at` のような完了の列は持たない
    - 1 日に送る上限（「[お知らせのメール](../../docs/deploy.md#お知らせのメール)」の節を参照）を数えるため、送ったメール
      1 通ごとに `email_sends` に行を作る。送る前に、直近 24 時間の行が上限より少ないときだけ作れる
      `INSERT ... SELECT` で枠を取り、Email Service が受け付けなかったら消す。テストメールも数え、通知の延期や削除で
      数が変わらないよう `email_deliveries` とは分けている。24 時間を過ぎた行は、スケジュール実行のたびに消す
  - `0044` で `cat_id` の NOT NULL を外すため、`0059` で `user_id` を足して CHECK 制約を変えるためにテーブルを
    作り直した。D1 では外部キー制約を無効にできず、DROP TABLE の暗黙の DELETE で `push_deliveries` の行が
    CASCADE で消えるため、退避してから戻している。次に作り直すときは `email_deliveries` も退避する
- `notifications`・`notification_settings` は `cat_id` を持つが、記録テーブルではない（猫自身の行動・状態の記録ではなく、アプリが生成した通知・その設定のため）。タイムライン機能（`14`）の集約対象からは除外する（「共通カラム規約」の代表の発生日時列の一覧にも含めない）
- `notification_preferences` は猫に紐付かない、アプリ全体で 1 行だけの設定（通知時刻・タイムゾーン）だったが、通知時刻は 18:00（日本時間）固定になったため現在は未使用（後続で削除予定）
- 掃除対象ごとの通知時刻は `cleaning_targets.notify_time`（`HH:MM`、15 分刻み、nullable）で持つ。NULL の場合は 18:00 に通知する
- ごはんの時間は家ごとに `feeding_schedules`（`household_id`・`time`（`HH:MM`、15 分刻み、日本時間））で持ち、
  同じ家に同じ時刻は 1 つだけ（`(household_id, time)` の一意インデックス）。家のメンバーなら誰でも追加・変更・削除でき、
  メンバーかどうかの判定は INSERT ... SELECT・UPDATE・DELETE の WHERE に含める（`src/application/feeding-schedules/mutations.ts`）
  - 通知は猫ごとではなく、家についての通知（`notifications.household_id`）として家に 1 件生成する。種類は
    `feeding_time`・`feeding_not_recorded`、`reference_id` は `feeding_schedules.id`。`notify_at_time`・
    `remind_if_not_recorded` で時間ごとにそれぞれの通知を出すかを持つ。猫のいない家には出さない
  - 各時刻の前後の範囲は、前の時刻との中間から次の時刻との中間まで（時刻が 1 つなら前後 12 時間）。
    範囲は始まりを含み終わりを含まない半開区間で、1 件の記録が隣り合う 2 つの時刻の両方に数えられない。
    家のどれかの猫のごはん記録の `occurred_at`（naive UTC）が範囲内にあれば記録があるとみなす
    （`src/domain/notifications/rules/feedingSchedule.ts`）
  - 記録がないときのリマインダーは、時刻から 1 時間ごとに、次の時刻の前まで出す。次の時刻まで 1 時間以下なら出さない。
    通知を出すかは、範囲の始まりから判定する時刻までの記録で決める。次の時刻との中間より後の記録も数えるため、
    その記録は、前の回のリマインダーを止め、次の回の記録にもなる
  - リマインダーは 1 回のごはんにつき 1 行で、2 回目からは `pending` の行の文言と `due_at`（リマインダーの予定の時刻）を
    書き換え、`read_at`・`pushed_at` を NULL に戻して `push_deliveries` を消し、Push を送り直す。同じ回を二重に送らない
    よう、`due_at` が今回より前の行だけを変える。完了・無視・延期にした行は変えず、その回のリマインダーは止まる。
    `email_deliveries` は消さないため、メールは 1 回目だけになる
  - Push の送信が長引いて次の回と重なっても、まだ送っていない回を送信済みにしないよう、`push_deliveries` への記録と
    `pushed_at` の更新は、`due_at` が送った回のままの行にだけ行う
  - 通知の INSERT は、ごはんの時間がまだ有効で範囲内に記録がないことを確かめる `INSERT ... SELECT` にし、
    判定してから INSERT するまでに記録・削除・オフにされた場合は作らない（`src/infrastructure/notifications/notificationGenerationRepository.ts`）。
    記録は判定した時刻ではなく INSERT する時点までのものを数え、スケジュール実行が遅れても判定後の記録を見落とさない
  - 直近の記録を猫ごとに期間で絞って読むため、`feeding_records` に `(cat_id, occurred_at)` のインデックスを設定する
  - ごはん記録を追加したときは、猫の家の未対応のごはんの通知を同じ `db.batch` で完了にする
  - ごはんの時間を削除したときは、その時間の未対応の通知を同じ `db.batch` で無視にする。通知をオフにしたときも、
    オフにした種類の未対応の通知を同じ `db.batch` で無視にする。対応済みの通知は、`reference_id` に外部キーがないため
    履歴として残す
- 詳細な判定ロジックは `src/domain/notifications/` を参照

## MCP の OAuth（`oauth_kv_entries`）

- MCP の OAuth 認可サーバー（`@cloudflare/workers-oauth-provider`）のクライアント登録・認可・トークンを
  保存する。ライブラリは Workers KV に保存する作りのため、キーと値（JSON の文字列）をそのまま持つ
  KV と同じ形のテーブルにし、`src/infrastructure/mcp/d1KvStore.ts` で KV の操作を実装している
- キー・値の形式はライブラリが決めるため、アプリのコードから直接読み書きしない
- `expires_at` を過ぎた行は無いものとして扱い、定期実行で削除する

## AI との接続の許可する範囲（`mcp_permissions`）

- 範囲の列は `src/db/schema/access-permission-columns.ts` の `accessPermissionColumns` にまとめる（API トークンの
  `api_tokens` にも残っているが、使っていない）。範囲の規則は `src/domain/external-access` に、設定画面・
  同意画面で共通のチェックボックスの部品は `src/presentation/external-access` に置く
- MCP のツールから読み取れる家・猫・記録の種類を、ユーザーが許可した接続ごとに 1 行で持つ
  （`user_id` + `client_id` の複合主キー）。範囲はトークン（OAuth の `props`）には持たせず、ツールが
  呼ばれるたびに読む（`src/infrastructure/mcp/permissions.ts`）。設定の「AIとの接続」の接続ごとのページ
  （`/settings/ai-connections/[connectionId]`）と同意画面（`/oauth/authorize`）で変えられる
  - `client_id`: OAuth のクライアントの ID。クライアント・grant は `oauth_kv_entries` にあるため外部キーに
    しない。同じクライアントにもう一度同意すると古い grant は解除されるため、ユーザーの接続の中で
    クライアントの ID は重ならない。ツールは、リクエストごとにアクセストークンの grant から求めた
    クライアントの ID（`src/infrastructure/mcp/clientId.ts`）で行を選ぶ。求められないときは読み取りを断る
  - 接続を設定の「AIとの接続」から解除すると、その接続の行も消す
- 読み取りも、書き込み・操作と同じく許可したものだけを持つ（許可リスト、#702・`0074`）。行が無い接続は、
  何も読み取れない。後から作った家・登録した猫は、許可し直すまで読み取れない
  - `readable_household_ids`: 読み取りを許可した家の ID（JSON の配列）
  - `readable_cat_ids`: 読み取りを許可した猫の ID（JSON の配列）。猫が今いる家の読み取りも許可しているときだけ
    読み取れる。保存時は、読み取りを許可した家の猫だけを残す
  - `readable_record_types`: 猫の ID ごとの、読み取りを許可した記録の種類（JSON のオブジェクト）。誕生日・お迎え日は
    プロフィールから求めるため対象外で、猫を読み取れれば読み取れる
  - #702 より前は、外したもの（拒否）を `excluded_household_ids`・`excluded_cat_ids`・`excluded_record_types` に
    持ち、ここに無いものはすべて読み取れた。`0074` で、適用した時点で読み取れていた家・猫・記録の種類をそのまま
    `readable_*` へ移した。行が無い接続（範囲の選択を追加する前に同意したもの）は移していない。`excluded_*` は
    アプリから読み書きしておらず、`0074` を適用してからデプロイが済むまで前のバージョンが使うため残している
    （デプロイの後のマイグレーションで削除する）
- 家・猫は外部キーにせず ID で持つ。削除された家・猫の ID が残っても、どの猫にも当てはまらなくなるだけで
  害はなく、次に保存したときに取り除かれる（保存時は、所属する家・参照できる猫の ID だけを残す）
- `catalog_operations`: 許可した共通のごはん商品の操作（JSON の配列、`0055`）。読み取りとは逆に許可したもの
  だけを持ち、行が無い接続・列を追加する前の行はどれも行えない。`users.role` が `admin` のユーザーだけが
  保存でき、許可した後に `admin` でなくなったユーザーの接続では、許可していても行えない

## AI との接続を最後に使った日時（`mcp_connection_usages`）

- 設定の「AIとの接続」に表示する「最終接続日時」を、ユーザーが同意した接続（OAuth の grant）ごとに 1 行で持つ
  （`user_id` + `grant_id` の複合主キー、`0049`）。`/mcp` へのリクエストのうち、アクセストークンから
  grant を求められたものごとに更新する（`src/infrastructure/mcp/clientId.ts`・`src/infrastructure/mcp/usages.ts`）
  - D1 への書き込みを減らすため、前回の記録から 60 秒以内のリクエストでは更新しない。判定は UPSERT の
    `ON CONFLICT DO UPDATE ... WHERE` に含め、1 文で行う。記録は `ctx.waitUntil` で行い、失敗しても MCP の
    応答には影響させない
  - grant（`oauth_kv_entries` の `grant:{userId}:{grantId}`）が期限内で残っているときだけ書き込む。
    grant の確認と書き込みを 1 文で行い、記録と並んで接続を解除されても、解除で消した行を作り直さない
    （解除は grant を消してからこの行を消す）
- `mcp_permissions` と違い、クライアントの ID ではなく grant の ID で持つ。ライブラリは CIMD のクライアントで
  認可コードの渡し先が違う場合などに、同じクライアントの grant を複数残すため、クライアントの ID では一覧の
  別の接続の日時が混ざる
- grant は `oauth_kv_entries` にあるため外部キーにしない。接続を設定の「AIとの接続」から解除すると、その接続の
  行も消す。同じクライアントにもう一度同意したときや grant の期限が切れたときは、ライブラリや定期実行が grant
  だけを消すため、grant が無くなった行は定期実行で消す（`purgeOrphanedMcpConnectionUsages`）
- 導入前から使っている接続や、接続してからまだ使っていない接続には行が無く、「記録がありません」と表示する

## API トークンとアクセス履歴（`api_tokens`・`api_access_logs`）

- API（`/api/v2`、`src/presentation/api`）のトークンを、発行したユーザーごとに持つ（`0072`）。`login_sessions`・
  `household_invitations` と同じく、トークンそのものは保存せず SHA-256 のハッシュ（`token_hash`）だけを持つため、
  トークンを表示できるのは発行したときだけ
  - 権限は「読む」「書く」の 2 つで、「読む」はいつでも使える。「書く」を許可しているかを `can_write` で持つ（`0087`、#1126）。
    NULL は、2 つに分ける前に発行した、終了した `/api/v1` のトークンで、もう使えない。その範囲を持っていた列
    （`mcp_permissions` と同じ `accessPermissionColumns`）は使っておらず、後のマイグレーションで消す
  - `expires_at` を過ぎたトークンは使えない。NULL は期限なし。期限が切れた行も、ユーザーが削除するまで残す
- API へのアクセスは `api_access_logs` に 1 行ずつ残す。メソッド・パス（クエリは残さない。GraphQL は実行した項目の名前を添える）・応答のステータス・IP アドレス
  （`CF-Connecting-IP`）・User-Agent を持つ
  - 残すのは、使えるトークンで認証できたリクエストだけ。応答の後に記録し、失敗しても応答には影響させない
  - 画面では、トークンを最後に使った日時（トークンごとの `created_at` の最大値）だけに使う
  - トークンを削除するときは、その履歴も同じ batch で消す。応答の後に記録するため、INSERT の WHERE でトークンが
    残っていることを確かめ、削除の後に履歴が残らないようにする
  - 古い履歴を自動で消す処理は持たない

## カレンダーの購読 URL（`calendar_feeds`）

- カレンダーアプリ（Google カレンダーなど）が購読する URL（#452、`src/application/calendar-feeds`）のトークンを、
  ユーザーごとに 1 行で持つ（`user_id` が一意、`0076`）。カレンダーアプリはログインできないため URL に含めたトークンで
  認証する。`api_tokens` と同じく、トークンそのものは保存せず SHA-256 のハッシュ（`token_hash`）だけを持つため、
  URL を表示できるのは発行したときだけ
  - 作り直すと同じ行の `token_hash` を差し替え（UPSERT）、前の URL は使えなくなる。停止すると行を消す
  - 読める予定は、読んだときにユーザーが所属している家のねこの分で決める。家の範囲などは持たない
- `last_accessed_at` は、カレンダーアプリが最後に読んだ日時。D1 への書き込みを減らすため、前回の記録から 1 時間以内の
  読み取りでは更新しない。読み取りに使ったトークンのハッシュを条件にし、作り直した後に前の URL で読んだ日時を残さない
  （作り直すときは NULL に戻す）

## AI 評価結果（`ai_evaluations`）

- AI 評価結果も個別の記録テーブルにカラムを持たせず、`ai_evaluations` テーブルで一元管理する
- `recordType` + `recordId` の polymorphic な組で対象レコードに紐付ける
- `model`・`promptVersion`・`aiOutput`・`evaluatedAt`・`userCorrection`（利用者による修正結果）・`mediaAssetId`（入力に使った画像・動画）を保存する
- MVP では AI 評価の呼び出しを実装せず、テーブル定義のみ用意する。実際の呼び出し実装は第3段階以降の PR で行う

## DB クライアント

- `src/db/client.ts` の `getDb(d1)` に D1 のバインディング（`env.DB`）を渡して、Drizzle のインスタンスを作る。D1 は呼び出し元から引数で受け取る
- 管理画面（`packages/admin`）と運用スクリプト（`scripts/*.mts`）も、`src/db/schema` を import して Drizzle で
  D1 を読み書きし、SQL を文字列で組み立てない。そのため、`src/db/schema` のファイルと `src/db/conditionalInsert.ts` は
  `drizzle-orm` と拡張子なしの相対パスだけを import し、`@/` のパスエイリアスを import しない
  - 運用スクリプトは `scripts/d1.mts` の `openDatabase` で、wrangler の `getPlatformProxy` から D1 のバインディングを取る
    （`--local` はローカルの SQLite、`--remote` はリモートのバインディング）
- D1 は 1 クエリあたりのバインドパラメーターが 100 個までなので、`inArray` などに可変長の値を渡すときは `src/db/batch.ts` の `chunkForBoundParameters` で分割して実行する。明細など可変長の行を 1 回の INSERT にまとめるときも同様で、`chunkRowsForInsert` で行を分割し、分割した INSERT を同じ `db.batch` に並べる

## テストについて

- D1 バインディングは Vitest から直接扱えないため、単体テストでは `drizzle-orm/sql-js`（WASM 版 SQLite）を使い、`drizzle/` に生成済みのマイグレーションを適用したうえでスキーマ定義への型安全なクエリを検証する（`src/db/schema/cats.test.ts` を参照）
- ネイティブビルドが必要な `better-sqlite3` ではなく `sql.js` を採用しているのは、Docker コンテナ等ビルドツールチェーンを持たない環境でも追加設定なくテストを実行できるようにするため
