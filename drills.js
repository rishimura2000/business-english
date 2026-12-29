// よくある間違いを直すための例題。種類（growth.js の POINTS）ごとに、コツ1つと、直す文3つ。
// 文は [直す前, 直した文, 言いたいこと, 相手の言葉や状況（要るときだけ）]
const DRILLS = {
  "冠詞": ["初めて出すものは a、相手もわかるものは the。数えられる名詞を、はだかで置かない。", [
    ["I have question about invoice.", "I have a question about the invoice.", "請求書について、質問があります。"],
    ["Could you send me contract by Friday?", "Could you send me the contract by Friday?", "金曜までに、契約書を送っていただけますか。"],
    ["We need bigger room for meeting.", "We need a bigger room for the meeting.", "その会議には、もっと大きい部屋が必要です。"]]],
  "時制": ["yesterday や last week があれば過去形。今も続くことは have ＋ 過去分詞。", [
    ["I send the quote yesterday.", "I sent the quote yesterday.", "昨日、見積もりを送りました。"],
    ["We work with them since April.", "We have worked with them since April.", "4月から、その会社と仕事をしています。"],
    ["I call you back tomorrow.", "I'll call you back tomorrow.", "明日、折り返しお電話します。"]]],
  "前置詞": ["曜日は on、時刻は at、期限は by。動詞と組みで覚える。", [
    ["Can we meet in Monday at the morning?", "Can we meet on Monday morning?", "月曜の朝に会えますか。"],
    ["Please reply until Friday.", "Please reply by Friday.", "金曜までに、お返事をください。"],
    ["Let's discuss about the price.", "Let's discuss the price.", "価格について話し合いましょう。"]]],
  "単数・複数": ["2つ以上なら s。information や equipment は、数えないので s を付けない。", [
    ["We ordered three printer last week.", "We ordered three printers last week.", "先週、プリンターを3台注文しました。"],
    ["Could you send me more informations?", "Could you send me more information?", "もう少し情報を送っていただけますか。"],
    ["One of our client has a question.", "One of our clients has a question.", "お客様の1人から、質問があります。"]]],
  "主語と動詞": ["he・she・it や会社1つなら、動詞に s。文には必ず主語と動詞を入れる。", [
    ["Our client want a discount.", "Our client wants a discount.", "お客様が、値引きを希望しています。"],
    ["The samples is ready.", "The samples are ready.", "見本の用意ができています。"],
    ["She don't have the new schedule.", "She doesn't have the new schedule.", "彼女は、新しい予定表を持っていません。"]]],
  "語順": ["「誰が → どうする → 何を → いつ」の順に置く。", [
    ["I yesterday sent the file to you.", "I sent the file to you yesterday.", "昨日、ファイルをお送りしました。"],
    ["Could you tell me when is the deadline?", "Could you tell me when the deadline is?", "締め切りがいつか、教えていただけますか。"],
    ["I like very much this plan.", "I like this plan very much.", "この案を、とても気に入っています。"]]],
  "単語の抜け": ["主語と動詞、それに to や it が抜けていないか確かめる。", [
    ["Is no problem.", "It's no problem.", "問題ありません。"],
    ["I want discuss the schedule.", "I want to discuss the schedule.", "予定について話し合いたいです。"],
    ["We will ready by Thursday.", "We will be ready by Thursday.", "木曜までに、準備ができます。"]]],
  "単語の選び方": ["日本語を1語ずつ置き換えず、いつも一緒に使う組み合わせで覚える。", [
    ["Please teach me your phone number.", "Please tell me your phone number.", "電話番号を教えてください。"],
    ["The price is a little expensive.", "The price is a little high.", "値段が少し高いです。"],
    ["Can I reserve a meeting with you?", "Can I schedule a meeting with you?", "打ち合わせの予定を入れてもいいですか。"]]],
  "頼み方": ["Could you ...? で始めると、命令に聞こえない。", [
    ["Send me the report.", "Could you send me the report?", "報告書を送っていただけますか。"],
    ["I want you to change the date.", "Would it be possible to change the date?", "日にちを変えていただくことはできますか。"],
    ["Wait a minute.", "Could you hold on for a moment, please?", "少しお待ちいただけますか。"]]],
  "断り方": ["I'm afraid ... でやわらげて、代わりの案を続ける。", [
    ["No, we can't do that.", "I'm afraid we can't do that, but we can offer another option.", "それは難しいのですが、別の案ならご用意できます。"],
    ["Friday is impossible.", "I'm afraid Friday is difficult for us. How about Monday?", "金曜は難しいです。月曜はいかがですか。"],
    ["I disagree.", "I see your point, but I have a different view.", "おっしゃることはわかりますが、私の考えは少し違います。"]]],
  "あいさつ": ["始まりは名乗りと用件、終わりはお礼。型を1つ決めておく。", [
    ["What do you want?", "How can I help you today?", "本日は、どのようなご用件でしょうか。", "相手があいさつをした。用件を聞く。"],
    ["I call about the meeting.", "I'm calling about the meeting.", "会議の件でお電話しました。", "電話がつながった。用件を伝える。"],
    ["Okay, bye.", "Thank you for your time. Have a great day.", "お時間をありがとうございました。良い一日を。", "話が終わった。あいさつをして終える。"]]],
  "短すぎる返事": ["Yes や No のあとに、理由か次の動きを1文足す。", [
    ["Yes.", "Yes, that works for me. I'll send you an invitation.", "はい、それで大丈夫です。招待を送ります。", "相手：Does Tuesday work for you?"],
    ["Not yet.", "Not yet, but we'll finish it by the end of the week.", "まだですが、今週中に終わらせます。", "相手：Is the design finished?"],
    ["No problem.", "No problem. I'll check it and get back to you today.", "大丈夫です。確認して、今日中にご連絡します。", "相手：Could you check the numbers again?"]]],
  "あいまいな返事": ["maybe で終わらせず、「誰が・何を・いつまでに」を言い切る。", [
    ["Maybe we can do it soon.", "We can finish it by next Wednesday.", "来週の水曜までに終えられます。", "相手：When can you finish it?"],
    ["I think it's a little difficult.", "I'm afraid we can't lower the price this time.", "申し訳ありませんが、今回は値下げできません。", "相手：Can you lower the price?"],
    ["Someone will check it.", "I'll check it with our team and email you tomorrow.", "チームに確認して、明日メールします。", "相手：Who will check it?"]]],
  "聞き返し方": ["What? は使わず、どこが聞こえなかったのかを伝える。", [
    ["What?", "Sorry, could you say that again, please?", "すみません、もう一度言っていただけますか。", "相手の話が、聞き取れなかった。"],
    ["I don't understand.", "I'm not sure I follow. Could you explain that part again?", "少しわかりませんでした。そこをもう一度説明していただけますか。", "相手の説明が、わからなかった。"],
    ["Speak slowly.", "Could you speak a little more slowly, please?", "もう少しゆっくり話していただけますか。", "相手が、とても早口で話している。"]]],
  "質問とのずれ": ["聞かれたことに最初の1文で答えてから、説明を足す。", [
    ["We are working very hard.", "It will be ready on Thursday. We are testing it now.", "木曜にできあがります。今、試験をしています。", "相手：When will it be ready?"],
    ["The new model is popular.", "Yes, it comes with a two-year warranty.", "はい、2年の保証が付いています。", "相手：Does it come with a warranty?"],
    ["We had a meeting yesterday.", "The main reason is the cost.", "一番の理由は、費用です。", "相手：Why did you change the plan?"]]],
  "事実の間違い": ["数字・日にち・名前は、うろ覚えで言い切らずに確かめる。", [
    ["Maybe the meeting is on Tuesday.", "Let me check the date and get back to you.", "日にちを確認して、折り返しご連絡します。", "相手：What day is the meeting? （日にちを覚えていない）"],
    ["Yes, everything is included.", "Let me confirm what is included before I answer.", "お答えする前に、何が含まれるか確認させてください。", "相手：Is delivery included? （確かではない）"],
    ["Sorry, I said Tuesday, but maybe Thursday.", "Let me correct that. The meeting is on Thursday.", "訂正します。会議は木曜です。", "日にちを言い間違えたことに気づいた。"]]],
};
/** 克服のしかた。コツのあとに続ける、[話す前に確かめること, 次の練習ですること]。 */
const STEPS = {
  "冠詞": ["名詞を言う前に「初めて出す？ 相手も知っている？」と自分に聞く。", "a question と the invoice のように、a と the を1回ずつ意識して使う。"],
  "時制": ["動詞を言う前に「終わったこと？ 続いていること？ これから？」を決める。", "sent・called・checked など、過去形の動詞を2つ使って報告する。"],
  "前置詞": ["日時を言う前に、曜日は on、時刻は at、期限は by を思い出す。", "by Friday のように、期限を1回伝える。"],
  "単数・複数": ["数を言ったら、すぐ後ろの名詞に s が要るか確かめる。", "three printers のように、数と名詞を続けて2回言う。"],
  "主語と動詞": ["文を始める前に「誰が」を決めて、動詞の形を合わせる。", "Our client wants ... のように、会社を主語にした文を1つ言う。"],
  "語順": ["日本語の順で話し始めず、まず「誰が・どうする」を言う。", "日時を必ず文の最後に置く。"],
  "単語の抜け": ["短い文でも、主語と動詞がそろっているか確かめる。", "It's ... と I want to ... で始まる文を1つずつ言う。"],
  "単語の選び方": ["日本語が浮かんだら、そのまま訳さず、知っている組み合わせを探す。", "schedule a meeting のような組み合わせを1つ使う。"],
  "頼み方": ["動詞で文を始めそうになったら、先に Could you と言う。", "頼みごとを Could you ... で2回言う。"],
  "断り方": ["No と言う前に I'm afraid と言って、代わりの案を考える時間を作る。", "断ったあとに How about ... で別の案を1つ出す。"],
  "あいさつ": ["始める前に、最初の1文と最後の1文を声に出しておく。", "最後に Thank you for your time. と言ってから終える。"],
  "短すぎる返事": ["Yes や No を言ったら、止まらずに because か I'll を続ける。", "どの返事も2文以上にする。"],
  "あいまいな返事": ["maybe と言いそうになったら、日にちか数字を1つ入れる。", "I'll ... by ... の形で、約束を1つ言う。"],
  "聞き返し方": ["わからないときは黙らず、まず Sorry, と言って間を作る。", "わざと1回、Could you say that again, please? と聞き返す。"],
  "質問とのずれ": ["答える前に、When・Who・How much のどれを聞かれたかを思い出す。", "1文目は必ず、聞かれたことの答えにする。"],
  "事実の間違い": ["数字や日にちを言う前に、メモを見て確かめる。", "最後に Let me confirm ... と言って、数字を1つ復唱する。"],
};
/** 細かい種類がない記録（大きな種類の名前）は、近いものから出す。 */
const NEAR = { "文法": "主語と動詞", "丁寧さ": "頼み方", "伝わりにくさ": "あいまいな返事", "内容の正確さ": "質問とのずれ" };

/** その種類のコツと、克服の手順と、例題。{ tip, steps: [話す前に, 次の練習で], list: [{ type, said, better, why, scene }] }。大きな種類のコツは growth.js のものを使うので、空で返す。 */
export function drill(title) {
  const [tip, list] = DRILLS[title] ?? DRILLS[NEAR[title]] ?? ["", []];
  return { tip: DRILLS[title] ? tip : "", steps: STEPS[title] ?? STEPS[NEAR[title]] ?? [], list: list.map(([said, better, why, scene]) => ({ type: "mistake", said, better, why, scene, isSample: true })) };
}
