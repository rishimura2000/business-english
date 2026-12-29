# Business English App

忙しいビジネスパーソンが、英語の電話と1対1の会議を音声 AI と練習する Web アプリ。終わるとすぐに採点とフィードバックが出る。画面は日本語。

- 公開ページ: https://village-stone.github.io/business-english/
- `main` がそのまま GitHub Pages の公開元。**`main` に入れると1分ほどで公開される。**

## 進め方

- やり取りは日本語。大項目は◆、中項目は・で整理する。
- `main` に入れる前に、変更の内容を見せて、持ち主の了解をもらう。了解はその変更だけに有効。
- このリポジトリが正本。別の場所にあるコピーで丸ごと上書きしない（直した所が元に戻る）。
- 最新の `main` から始める。ほかの作業と重なったら、ファイルごと置き換えず、差分を合わせる。
- リポジトリは公開。API キー、個人情報、実在の会社名・人の名前・機密を、コードにもコミットにも書かない。

## 作り

HTML・CSS・JavaScript（ES modules）だけ。ビルド、外部ライブラリ、サーバー、自動テストはない。足さない。

- `app.js`: 画面と進行。会話の流れは `begin` → `connect` → `enter` → `talk` → `tick`
- `modes.js`: 電話と会議の違い。`stages.js`: それぞれの会話画面と、相手への合図（`cues`）
- `calls.js`・`meetings.js`: 基本の場面。`plans.js`・`work.js`: 仕事に合う場面を AI に作ってもらう
- `live.js`: Gemini Live との音声のやり取り。`mic.js`: マイク。`partner.js`・`cast.js`・`noise.js`: なまり、相手役、雑音
- `gemini.js`: 文章の AI への頼み方。`grade.js`: AI の採点。`quick.js`・`rules.js`: すぐに出す仮の採点。`fluency.js`: 間と速さ
- `growth.js`: 記録、レベル、復習。`habits.js`・`rephrases.js`・`drills.js`: 表現の提案と練習。`motivation.js`: 目標と声かけ
- `reader.js`: お手本の声。`speech.js`: 復習の音声入力。`sounds.js`: 効果音
- `store.js`: ブラウザへの保存。`backup.js`: 書き出しと読み込み
- `marks.js`・`visuals.js`・`character.js`: 印、図、人物の絵

## ファイルを変えたら: 版の番号と CSP

`index.html` には、変えたファイルを確実に読み直させるための番号（`?v=` = sha256 の先頭10文字）と、importmap を許可する CSP のハッシュがある。**ハッシュが合わないと、ブラウザは importmap を丸ごと無視する。** アプリは動くので気づきにくいが、番号が効かず、古いファイルと新しいファイルが混ざることがある。

`.js` か `style.css` を変えたら、コミットの前にリポジトリの一番上で動かす:

```sh
python3 - <<'PY'
import base64, hashlib, re
page = open("index.html", encoding="utf-8", newline="").read()
version = lambda m: f"{m[1]}?v={hashlib.sha256(open(m[1], 'rb').read()).hexdigest()[:10]}"
page = re.sub(r"([\w-]+\.(?:js|css))\?v=[0-9a-f]{10}", version, page)
table = re.search(r'<script type="importmap">(.*?)</script>', page, re.S)[1]
digest = base64.b64encode(hashlib.sha256(table.encode()).digest()).decode()
page = re.sub(r"'sha256-[^']+'", f"'sha256-{digest}'", page, count=1)
open("index.html", "w", encoding="utf-8", newline="").write(page)
PY
```

- 新しい `.js` を足したら、importmap にも1行足してから動かす。
- `mic.js` は `addModule` で読むので番号が効かない。中身を変えるときはファイル名も変え、`app.js` と importmap も直す。
- 外部の通信先を足すときは、CSP の `connect-src` も直す。

## 確かめ方

`python3 -m http.server 8000` を動かして http://localhost:8000 を開き、コンソールに CSP などのエラーがないことを見る。会話と採点を試すには、設定に Gemini の API キーが要る。音とマイクの動きは iPhone の実機でパソコンと違うので、試していなければ「実機では未確認」と伝える。

## 変えないこと（理由がある決まり）

- 電話を受けて黙っていると、約1.2秒で相手に話すよう合図する（声が出るのは2秒ほど）。自分が話したのに返事がなければ、約3秒でうながす。
- 電話を受けたときは、つながった音を鳴らさない。マイクが拾い、自分の声と間違える。
- 通話と会議の間は、ボタンの効果音を鳴らさない。これもマイクが拾うため。
- スマホでは、相手の最初の声から10秒の間、相手が話している間だけマイクを止める。声が回り込むと、AI が割り込まれたと思って話を止める。
- 会話中、音の出口（`c.speaker`）の時計が約1秒止まったら、動かし直し、だめなら作り直す（`watchSound`）。正常なときは触らない。`talk` で `resume` を呼ばない。iPhone で音が消えた報告のあとに外した。
- AI の考える量は `LOW`。`MINIMAL` にすると、途中で壊れた返事が来る。
- 混雑（503）は間をあけて同じ AI に頼み直す。上限（429）は頼み直さず、控えの AI に回す。
- API キーは最初から「このブラウザに保存する」。書き出しファイルには入れない。
- 練習の記録はブラウザの中だけにある。`store.js` の名前や形を変えるときは、今ある記録を読めるようにする。

## 画面と採点の好み

- 文字は少なく、短く。項目は多くても3つほど。詳しい内容はトグルにして、最初は閉じておく。
- 白い背景に深い緑（`#0e5a4f`）。落ち着いたビジネス向けの見た目で、かわいくしすぎない。
- 採点は厳しめで、速く、毎回必ず出す。100点満点で、内容が40点、文法・流暢さ・丁寧さ・単語・正確さが各12点。70点で合格。
- コードのコメントは、今あるものに合わせて、短い日本語で「なぜ」を書く。
