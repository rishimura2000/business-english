// 仕事でよく使う言い換え。AI の言い換えに足して出す。
// [くせになりやすい言い方, 見つけ方, 言い換え, 例文, 例文の意味, 使いどころ, ほかの言い方 [[英語, 意味], …]]
const LIST = [
  ["I want to …", /\bi want( to)?\b/i, "I'd like to …", "I'd like to confirm the delivery date.", "納品日を確認したいのですが。", "I want は、仕事では直接的に聞こえます。", [["I was hoping to …", "できれば〜したいのですが"], ["I'm looking to …", "〜したいと考えています"]]],
  ["Can you …?", /\bcan you\b/i, "Could you …?", "Could you send me the quote by Friday?", "金曜までに、見積書を送っていただけますか。", "Could にするだけで、丁寧な頼み方になります。", [["Would you be able to …?", "〜していただくことはできますか"], ["Would you mind …ing?", "〜していただいてもよろしいですか"]]],
  ["I think …", /\bi think\b/i, "In my view, …", "In my view, the second plan is safer.", "私の考えでは、2つ目の案のほうが安全です。", "I think が続くと、自信がなさそうに聞こえます。", [["I'd say …", "〜だと思います（やわらかい）"], ["I'm confident that …", "〜だと確信しています"]]],
  ["OK. / Okay.", /\b(ok|okay)\b/i, "That works for me.", "That works for me. Let's go with Tuesday.", "それで大丈夫です。火曜にしましょう。", "何に同意したのかが、はっきり伝わります。", [["Sounds good.", "いいですね"], ["Understood.", "承知しました"]]],
  ["I don't know.", /\bi (don't|do not) know\b/i, "Let me check and get back to you.", "Let me check and get back to you by noon.", "確認して、正午までに折り返します。", "「知らない」で終わらせず、次の動きを伝えます。", [["I'm not sure, but I'll find out.", "確かではないので、調べます"], ["I don't have that information right now.", "今は手元に情報がありません"]]],
  ["Sorry.", /\bsorry\b/i, "I apologize for …", "I apologize for the late reply.", "お返事が遅くなり、申し訳ありません。", "何についてのおわびかを、はっきり伝えます。", [["Thank you for your patience.", "お待ちいただき、ありがとうございます"], ["Sorry about that.", "すみません（軽いおわび）"]]],
  ["I can't …", /\bi (can't|cannot|can not)\b/i, "I'm afraid I can't …", "I'm afraid I can't join on Monday, but Tuesday works.", "あいにく月曜は出られませんが、火曜なら大丈夫です。", "断る前にひとこと添えると、やわらかくなります。", [["I won't be able to …", "〜することができません"], ["That may be difficult.", "それは難しいかもしれません"]]],
  ["… problem", /\bproblems?\b/i, "… issue", "We have a small issue with the schedule.", "日程について、少し問題があります。", "problem は重く聞こえることがあります。", [["concern", "気がかりなこと"], ["challenge", "課題"]]],
  ["maybe", /\bmaybe\b/i, "It's likely that …", "It's likely that we'll finish by Friday.", "金曜までに終わる見込みです。", "maybe は、あいまいで頼りなく聞こえます。", [["We expect to …", "〜する見込みです"], ["There's a chance that …", "〜の可能性があります"]]],
  ["Please tell me …", /\b(please )?tell me\b/i, "Could you let me know …?", "Could you let me know the total cost?", "合計の費用を教えていただけますか。", "tell me は、命令に聞こえることがあります。", [["I'd like to know …", "〜を知りたいのですが"], ["Could you walk me through …?", "〜を順に説明していただけますか"]]],
  ["very …", /\bvery\b/i, "extremely / highly", "Your feedback was extremely helpful.", "ご意見は、とても参考になりました。", "very ばかりだと、単調に聞こえます。", [["really", "本当に（会話向き）"], ["particularly", "特に"]]],
  ["I need …", /\b(i|we) need\b/i, "We'll need …", "We'll need the final numbers by Thursday.", "木曜までに、確定した数字が必要になります。", "I need は、要求に聞こえることがあります。", [["It would help to have …", "〜があると助かります"], ["We require …", "〜が必要です（書類や契約向き）"]]],
  ["What?", /\bwhat\?|\bpardon\b|\bone more time\b/i, "Could you say that again, please?", "Sorry, could you say that again, please?", "すみません、もう一度言っていただけますか。", "What? だけだと、失礼に聞こえます。", [["I didn't quite catch that.", "うまく聞き取れませんでした"], ["Could you slow down a little?", "少しゆっくり話していただけますか"]]],
  ["No problem.", /\bno problem\b/i, "Certainly.", "Certainly. I'll send it this afternoon.", "かしこまりました。今日の午後にお送りします。", "お客様には、Certainly のほうが丁寧です。", [["Of course.", "もちろんです"], ["I'd be happy to.", "喜んで"]]],
  ["But …", /\bbut\b/i, "That said, …", "The price is good. That said, we need it sooner.", "価格は良いです。とはいえ、もっと早く必要です。", "相手の話を受け止めてから、反対のことを言えます。", [["However, …", "しかしながら"], ["At the same time, …", "その一方で"]]],
  ["I will call you.", /\bi('ll| will) (call|contact|email)\b/i, "I'll get back to you.", "I'll get back to you by the end of the day.", "今日中に、折り返しご連絡します。", "期限を足すと、信頼される約束になります。", [["I'll follow up by email.", "メールで改めてご連絡します"], ["I'll keep you posted.", "進み具合をお知らせします"]]],
];

/** 言い換えの一覧。実際に言ったものを多い順に出し、足りない分は、まだ言っていないものから補う。sentences: これまでに話した文 */
export function rephrases(sentences) {
  return LIST.map(([habit, test, phrase, better, japanese, why, others]) => ({ habit, phrase, better, japanese, why, others: others.map(([english, meaning]) => ({ english, japanese: meaning })), count: sentences.filter(s => test.test(s)).length }))
    .sort((a, b) => b.count - a.count);
}
