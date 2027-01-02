# スマホアプリから使うための API

#933 の段階 3 で足したもの。iOS アプリの本体は [ios-app.md](ios-app.md) にある。ログインの流れと引数は
[`docs/deploy.md`](../deploy.md) の「スマホアプリのログイン」、GraphQL の決まりは [`AGENTS.md`](../../AGENTS.md) の「GraphQL」にある。

## ログイン

- 端末のブラウザで Auth0 にログインし、1 回だけ使える短命のコードをアプリへ渡して、セッションのトークンと交換する（**決定**、#965）。
  アプリに戻す URL にトークンを載せない
- 引数と応答の名前は OAuth 2.0 と PKCE に合わせた。アプリの側でライブラリ（AppAuth など）を使えるようにするため。canshi を OAuth の
  認可サーバーとして外に開くものではなく、戻り先はコードに書いたものだけを受け付ける
- **要確認** 戻り先は `app.canshi:/login/callback` にした（#965）。iOS アプリの ID は `app.canshi.CANSHI` だが、URL スキームは
  ID と同じでなくてよいため、このまま使える（#1227）
- 自分の URL スキームは、ほかのアプリも名乗れる。コードを横取りされても使えないよう PKCE を必須にし、横取りする側のアプリが自分で
  ログインを始めても操作なしには終わらないよう、Auth0 に `prompt=login` を付けている（RFC 8252 の 8.6）。どちらも外さない
- **要確認** アプリも、Web と同じ期限の 2 つのトークンを持つ（#1220）。ブラウザと違い、`Authorization` ではセッショントークンだけを
  受け付け、作り直しはアプリが `grant_type=refresh_token` で行う。7 日使わないとログインし直しになるため、アプリには短ければ、
  アプリだけ長くする
- アプリは、作り直しを同時に 1 つだけにし、新しい 2 つのトークンを一緒に保存する。前のリフレッシュトークンを 5 分を過ぎてから
  送ると、ログアウトになる

## 写真・ファイル

- 写真・動画の本体は GraphQL で送らず、Web と同じ `POST /api/media/uploads` と `/media/<id>`・`/media/<id>/thumbnail` を
  `Authorization: Bearer` で使う（#966）。記録の出力の zip（`downloadUrl`）と、招待した人のアイコン（`createdByIconUrl`）も同じ
- `Authorization` があるときは、使えないトークンでも Cookie を見ずに 401 にする。画面とアプリの両方が使う経路では、
  `requireSession` で確かめる
- 写真は、縮小した画像（`thumbnail`）を送らなくてよい。サムネイルはサーバーで作る（#972）。動画は、アプリで切り出した 1 場面を
  `thumbnail` として一緒に送る。ないと断る
- 登録した直後は、`/media/<id>/thumbnail` が元の写真を返す。後からサムネイルに変わるため、アプリでは応答の `Cache-Control` に従う
- 受け付ける画像は JPEG・PNG・WebP・GIF・HEIC。iPhone の写真（HEIC）は、アプリで変換せずにそのまま送ってよい（#975）。サーバーで
  JPEG に変換してから応答するため、送り終えてから応答まで数秒かかる。503 が返ったら、時間をおいて送り直す

## 版

- 対応する最低の版は、GraphQL ではなくログインの要らない `GET /api/app/compatibility` で返す（#967）。GraphQL は構文解析の前に
  ログインを確かめるため。値はコードの定数で持ち、管理画面からは変えない。**要確認** 今は `0.0.0`（すべての版に対応）
- **決定** 版は User-Agent に `CANSHI/1.2.3 (iPhone; iOS 26.1)` の形で入れる（#967 のコメント）。使われている版は、別の記録を
  作らず `login_sessions.user_agent` に残す

## アカウントの削除

- App Store も Google Play も、アカウントを作れるアプリにはアプリの中での削除を求めているため、GraphQL からも削除できる（#968）。
  Web の画面と同じ `Viewer.accountDeletion` を見せて確かめてもらい、その `version` を付けて `deleteAccount` を呼ぶ。決まりは
  [accounts-and-inquiries.md](accounts-and-inquiries.md) の「アカウントの削除」にある
- `CONFLICT` が返ったら、`accountDeletion` を読み直して、もう一度確かめてもらう。削除した後は、持っているトークンを捨てる
- 利用規約の改定の適用を始めるまでは、管理者だけが使える（#1053）。ほかのユーザーでは、`accountDeletion` も `deleteAccount` も
  `NOT_FOUND` になる。アプリを審査に出す前に、すべてのユーザーに公開する
