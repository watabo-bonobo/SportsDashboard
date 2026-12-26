# 観戦ダッシュボード

日本のサッカー（日本代表・J1・天皇杯・ルヴァンカップ）、プロ野球、日本人選手のいるメジャーリーグ、ハンドボール、バレー、バスケ日本代表、卓球などの
**予定・放送局／ネット配信・結果** を1画面にまとめる静的Webアプリです。

- 上段: 競技ごとの「次の日本代表戦・注目イベント」とカウントダウン
- 左: これからの予定（日付ごと。開催中の大会は先頭）
- 右: 直近30日の結果
- 競技での絞り込み、「日本代表・注目のみ」表示（設定はブラウザに保存）
- 各試合から Google カレンダーに追加、情報の出典へのリンク
- 「更新」ボタンでページを開いたまま最新のデータを取り直す（データは1時間ごとに自動収集）

公開URL（GitHub Pages）: https://watabo-bonobo.github.io/SportsDashboard/

## 使い方

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # ロジックと events.json の形式チェック
npm run build    # dist/ に静的ファイルを出力
```

`?now=2026-10-07` を URL に付けると「今日」を差し替えて表示を確認できます。

## データの集め方

GitHub Actions（`.github/workflows/deploy.yml`）が **1時間ごと** に各サイトの公開ページを読み取り、
前回のデータに重ねてから GitHub Pages に公開します。サイトを開いたときと「更新」ボタンを押したときは、
その時点で公開されている最新のデータを読み込みます。

| 収集元 | 取れる情報 | 処理 |
| --- | --- | --- |
| JFA「SAMURAI BLUE 日程・結果」 | 日本代表の日程・対戦相手・会場・結果 | `collector/sources/jfa-samuraiblue.js` |
| Ｊリーグ公式「今週の日程・結果」と各 J1 クラブの「日程・結果」（`/club/{クラブ}/day/`） | J1・ルヴァンカップ・天皇杯の時刻・会場・放送局・結果（クラブ別ページで数節先まで） | `collector/sources/jleague.js` |
| Ｊリーグ公式 ACL 日程・結果（`/acle/match/`・`/acl2/match/`） | ACLエリート・ACL Two のＪクラブの試合（シーズン全日程）の時刻・会場・配信・結果 | `collector/sources/jleague.js` |
| NPB「試合日程・結果」（今月・来月） | プロ野球の日程・時刻・球場・結果 | `collector/sources/npb.js` |
| MLB 公式データ（statsapi.mlb.com） | 日本人選手が所属するチームの試合（直近3日〜7日先）・結果。ポストシーズンは注目扱い | `collector/sources/mlb.js` |
| 日本バレーボール協会「日本代表 日程」 | 男女日本代表の大会・期間・会場 | `collector/sources/jva.js` |
| 日本ハンドボール協会「日本代表」 | 男女日本代表（彗星JAPAN・おりひめジャパン）の大会と期間（合宿・遠征は除く） | `collector/sources/jha.js` |
| リーグＨ「日程・結果」 | ハンドボールのトップリーグ（男女）の直近7日〜3週間先の試合・結果 | `collector/sources/leagueh.js` |
| テレ東卓球「大会日程」 | WTT・ITTF の大会と期間（掲載中の全年分。1件も読めないときは失敗として記録） | `collector/sources/tvtokyo-tabletennis.js` |

自動で取れない情報（バスケ日本代表、代表戦や野球の放送局など）は `public/data/events.json` に手で書きます。
収集した情報と同じ試合があれば、手入力の放送局や時刻は残したまま、結果などが上書きされます。
過去60日より前の試合は自動で消えます。

順位表は J1（Ｊリーグ公式）、プロ野球（NPB「チーム勝敗表」）、リーグＨ（シーズン開幕後）を集め、
画面右の「順位表」タブに表示します。取れなかった表は前回のものを表示し続けます。
J1 の表には、Ｊリーグ・データサイト「日程・結果検索」（`data.j-league.or.jp/SFMS01/`）の今シーズン全結果から計算した
各チームの直近5試合（勝・分・敗）と節ごとの順位を付けます（`collector/sources/jleague-data.js`）。
プロ野球の表にも、NPB の月別日程（3月から今月まで）の結果から各チームの直近5試合を付けます。クライマックスシリーズは数えず、順位表の試合数までを公式戦として扱います（`collector/sources/npb.js`）。「鹿島」タブでは鹿島の順位・直近5試合・順位の推移を表示します。

鹿島と日本代表（SAMURAI BLUE）の試合結果には得点者を表示します。鹿島はＪリーグ公式の試合ページ、日本代表は JFA の試合結果データ（`/national_team/samuraiblue/{大会}/match/schedule.json`）から読みます。得点の数がスコアと合わないとき（速報の途中など）は表示しません。一度取れた試合は次回以降読み直しません（鹿島）。

「鹿島」タブでは、メンバーと出られない選手（代表招集・負傷・出場停止）も表示します（`collector/sources/kashima-squad.js`）。

- メンバーと成績: Ｊリーグ公式のクラブ選手一覧と各選手のページから、今季 J1 の出場・得点・アシスト・警告・退場を読みます。選手ページは6時間ごとに読み直します。
- 代表招集・負傷: 鹿島公式のお知らせ（チーム情報）の「〜代表選出のお知らせ」「〜負傷のお知らせ」を読みます。代表は本文の日程から期間を取り、終わったら外します。負傷はクラブが復帰を発表しないことが多いので、負傷した日より後に試合に出たら外します。
- 出場停止: Ｊリーグ公式ニュースの「出場停止選手のお知らせ」から鹿島の選手を読み、停止になる試合の日が過ぎたら外します。

各サイトのページの作りが変わると、そのサイトの分だけ収集が止まります（他のサイトと前回データはそのまま表示されます）。
ローカルでの試し方: `node collector/collect.js "" public/data/events.json /tmp/out.json`

### 手入力データの形式

```jsonc
{
  "id": "samurai-20261114",            // 一意なID
  "sport": "soccer",                    // soccer | baseball | volleyball | basketball | handball | tabletennis
  "competition": "KALLANG FOOTBALL SERIES SINGAPORE",
  "round": "第9節",                     // 任意
  "home": "日本", "away": "ブラジル",    // 対戦形式の場合
  "title": "WTTチャンピオンズ 2026",     // 大会形式の場合（home/away の代わり）
  "start": "2026-11-14T19:15:00+09:00", // 時刻未定なら "2026-11-14"
  "end": "2026-11-21",                  // 複数日の大会のみ
  "venue": "シンガポール・ナショナルスタジアム",
  "broadcasts": [
    { "name": "テレビ朝日系", "kind": "tv" },  // tv=地上波 / bs=BS・CS / net=配信
    { "name": "U-NEXT", "kind": "net", "url": "https://video.unext.jp/", "note": "補足" }
  ],
  "result": { "home": 2, "away": 1, "note": "PK 5-4" },
  "featured": true,                     // 日本代表など。上段カードと強調表示の対象
  "source": "https://..."               // 出典
}
```

`npm test` で必須項目や日付形式の誤り、収集処理の動作を確認できます。

## 公開（GitHub Pages）

`main` への push 時と1時間ごとに `.github/workflows/deploy.yml` が収集とデプロイを行います。
初回のみリポジトリの Settings → Pages → Source を「GitHub Actions」にしてください。

- GitHub は混雑すると定期実行を間引くので、15分おきに起動し、前回の公開（github-pages 環境のデプロイ）から50分たっていないときは収集を飛ばします。定期実行で取得元のサイトに読みに行くのは1時間に1回までです（`main` への push と手動実行はいつでも収集します）。
- 公開リポジトリは60日間コミットが無いと定期実行が止まるので、最後のコミットから45日たつと Actions が空のコミットを1つ積みます（`keepalive` ジョブ）。
