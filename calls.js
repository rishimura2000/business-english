// 電話の練習の設定。相手・細かい条件・予想外の出来事は、かけるたびに変わる。
//
// どの練習も「受ける」と「かける」を選べる。goals・starts・screens は [受けるとき, かけるとき] の組。
// starts: 電話の始まりに相手役がすること
// partnerLeads: 相手からかかってくるなら true。場面には、最初に選ばれている向きを書く
// items: 採点する項目。rule は AI への判定の決まり、test は AI を待たずに出す仮の判定（0〜2）、fix は直し方
// me・partner・situations・aim・steps: 始める前に見せる、自分・相手・状況・目的・やること
// goals: 採点の AI に渡す目的
// company: 自分の会社。なければ Aoba Training
// say: 始める前に見せるフレーズと訳。{ } の中が言えたら、使えたとみなす。%c は自分の会社名
// make(): 毎回の相手と条件。answers はふり返りで見せる正しい情報

import { choose, manner, HARD_PHRASES } from "./partner.js";
import { pick, person, setCast } from "./cast.js";

const count = (...tests) => tests.filter(Boolean).length;

const paces = {
  easy: "Speak slowly and clearly, with short sentences and common words. Be patient.",
  normal: "Speak at a normal business phone pace.",
  hard: "Speak fast, use contractions and natural idioms, sometimes interrupt, and press for a clear answer when the reply is vague.",
};

const answering = {
  key: "opening", label: "名乗って、感じよく電話に出た", say: ["Hello, %c. This is [your name] speaking. {How may I help you}?", "はい、%cの（名前）です。ご用件を承ります。"], max: 6,
  rule: "gave the company name or their own name AND a polite offer of help = 2. Only one = 1.",
  test: t => count(/\b(aoba|this is|speaking|my name)\b/i.test(t.opening), /\bhelp\b/i.test(t.opening)),
  fix: "最初に会社名を名乗り、How may I help you? と続けましょう。",
};
const calling = {
  key: "opening", label: "名乗って、用件をはっきり切り出した", say: ["Hello, this is [your name] from %c. {I'm calling about} ...", "%cの（名前）です。…の件でお電話しました。"], max: 6,
  rule: "gave their own name or company AND said early why they are calling = 2. Only one = 1.",
  test: t => count(/\b(aoba|this is|my name)\b/i.test(t.opening), /\b(calling|call you|call about|like to|wanted to)\b/i.test(t.opening)),
  fix: "This is 名前 from 会社名. I'm calling about ... と、名前と用件から始めましょう。",
};
// 出だしの項目は、向きが決まってから answering か calling に置き換える。
export const opening = { key: "opening" };
export const closing = (what, form, fix, say) => ({
  key: "closing", label: "次にすることを伝え、あいさつして切った", say, max: 5,
  rule: `said what happens next (${what}) AND said thank you or goodbye = 2. Only one = 1.`,
  test: t => count(form.test(t.ending), /\b(thank|thanks|bye|goodbye|good day)\b/i.test(t.ending)),
  fix,
});

const list = [
  {
    id: "inquiry", icon: "chat", title: "問い合わせ", partnerLeads: true,
    me: "英語研修の会社 Aoba Training の受付担当", partner: "研修に興味がある会社の人（初めての相手）",
    situations: ["初めての会社から、問い合わせの電話がかかってくる。",
      "留守番電話に「研修に興味がある」と残した人へ、折り返しかける。名前は聞き取れていない。"],
    aim: "資料を送れるように、相手の情報を正確につかむ", steps: ["名前をつづりまで確かめる", "どの研修を、誰が受けるのか聞く", "メールアドレスを復唱する", "資料を送ると伝えて切る"],
    goals: ["問い合わせの電話を受ける。相手の名前を正しく書き取り、用件と、資料の送り先を聞き出す。",
      "留守番電話に問い合わせを残した人へ、折り返しかける。相手の名前を正しく書き取り、用件と、資料の送り先を聞き出す。"],
    screens: ["Unknown Caller", "Customer"],
    starts: ["After greeting them, say your name once at natural speed and say you are calling about their services. Do not spell your name and do not explain everything at once.",
      "Earlier you left them a voice message saying only that you are interested in their services. Answer with a simple hello, without your name. Say your name once at natural speed after they introduce themselves or ask. Do not spell it and do not explain everything at once."],
    notes: ["名前は、つづりまで確かめて記録する", "資料は、メールで送れる"],
    items: [
      { key: "name", label: "相手の名前を、つづりまで確認した", say: ["{Could you spell} your name for me, please?", "お名前のつづりを教えていただけますか。"], max: 18,
        rule: "asked for the spelling AND confirmed it by repeating it correctly = 2. Only asked for or heard the spelling = 1.",
        test: (t, c) => c.caller.name.split(" ").some(p => t.spelled.includes(p.toLowerCase())) ? 2 : count(/\bspel(l|led|ling|t)\b/i.test(t.all)),
        fix: "名前は、つづりを尋ねて1文字ずつ復唱しましょう。" },
      { key: "address", label: "資料の送り先（メール）を正しく受け取った", say: ["{Let me read that back}. It's ... at ...", "復唱します。…アットマーク…ですね。"], max: 15,
        rule: "got the email address AND repeated it correctly = 2. Only asked for it = 1.",
        test: (t, c) => t.letters.includes(c.host) && /\bat\b|@/i.test(t.all) ? 2 : count(/\be-?mail|address\b/i.test(t.all)),
        fix: "メールアドレスは、最後まで復唱して確かめましょう。" },
      { key: "purpose", label: "用件を具体的に聞き出した", say: ["{May I ask} which course you're interested in, and who it's for?", "どの研修にご興味があり、どなたが受けられるのか伺えますか。"], max: 11,
        rule: "found out which course AND who it is for = 2. Only one of them = 1.",
        test: t => count(/\b(which|what (kind|type|sort|course|service|training)|interested in|looking for)\b/i.test(t.all), /\b(how many|who (is|will|are|would)|your team|participants|people|members|managers)\b/i.test(t.all)),
        fix: "どの研修を、誰が受けるのかまで聞きましょう。" },
      opening,
      closing("for example, sending the brochure", /\b(send|e-?mail|follow up|get back|contact)\b/i, "資料を送ることを伝え、お礼を言ってから切りましょう。", ["{I'll send you} the brochure today. Thank you for calling.", "本日、資料をお送りします。お電話ありがとうございました。"]),
    ],
    make() {
      const caller = { ...person(), company: pick(["Harbour Foods", "Lotus Software", "Northgate Logistics"]) };
      const host = caller.company.toLowerCase().replace(/[^a-z]/g, "");
      const email = `${caller.name.split(" ")[0].toLowerCase()}@${host}.example`;
      const need = pick(["business English training for a team of twelve people, starting in spring", "a presentation skills course for eight new managers", "online customer service training for a support team of five"]);
      return { caller, host, answers: [["名前", caller.name], ["会社", caller.company], ["メール", email], ["用件", need]],
        role: "You have never used this company before.",
        want: `You are interested in ${need}. You would like a brochure sent to you.`,
        facts: `Email: ${email}`,
        flow: `- Give the spelling, the details of your need and your email address only when asked. Spell slowly, letter by letter.
- If they never ask how to spell your name, hint at it once at most, with something like "Did you get my name all right?"`,
        twist: pick(["Ask roughly how much it costs.", "Ask whether lessons can be held in the evening.", "When giving your email address, first say a slightly wrong one, then correct yourself.", "Someone speaks to you in your office. Say sorry, one second, then ask what the other person just said."]) };
    },
  },
  {
    id: "message", icon: "note", title: "伝言を預かる", partnerLeads: true,
    me: "英語研修の会社 Aoba Training の社員。佐藤さんの同僚", partner: "佐藤さんの取引先",
    situations: ["佐藤さんあての電話がかかってくる。佐藤さんは会議中で、3時に戻る。",
      "佐藤さんに不在着信があった。会議中の本人に代わって折り返す。佐藤さんは3時に戻る。"],
    aim: "佐藤さんがすぐ動けるように、伝言と番号を預かる", steps: ["今は出られないことと、戻る時間を伝える", "伝言を預かり、内容を確かめる", "電話番号を復唱する", "必ず伝えると約束して切る"],
    goals: ["同僚の佐藤さんあての電話を受ける。今は出られないことを伝え、伝言と電話番号を正確に預かる。",
      "同僚の佐藤さんに不在着信があった。今は出られない佐藤さんに代わって折り返し、伝言と電話番号を正確に預かる。"],
    screens: ["Unknown Caller", "Missed Caller"],
    starts: ["After greeting them, say who you are and ask to speak to Ms. Sato.",
      "You called Ms. Sato earlier and she did not pick up, so you expect this call to be from her. Answer with your company name and your name. After they introduce themselves, ask whether you can speak to Ms. Sato."],
    notes: ["佐藤さん（Ms. Sato）は会議中。午後3時に戻る", "あなたの会社は Aoba Training", "予定の中身など、社内のことは話さない"],
    items: [
      { key: "number", label: "電話番号を聞き、正しく復唱した", say: ["{Let me repeat} the number. Five five five ...", "番号を復唱します。5、5、5…"], max: 18,
        rule: "got the phone number AND repeated every digit correctly = 2. Only asked for or heard it = 1.",
        test: (t, c) => t.digits.includes(c.number) ? 2 : count(/\b(number|call you back|reach you)\b/i.test(t.all)),
        fix: "電話番号は、聞いたあとに全部の数字を復唱しましょう。" },
      { key: "message", label: "伝言の中身を正しく受け取った", say: ["{Would you like to leave a message}?", "ご伝言を承りましょうか。"], max: 15,
        rule: "offered to take a message AND confirmed its content correctly = 2. Only offered or only listened = 1.",
        test: (t, c) => count(/\bmessage|tell her|let her know|pass\b/i.test(t.all), c.word.test(t.all)),
        fix: "伝言を預かると申し出て、内容を自分の言葉で確かめましょう。" },
      { key: "absent", label: "不在と、戻る時間を伝えた", say: ["{I'm afraid} she's in a meeting until three.", "あいにく、3時まで会議に出ております。"], max: 11,
        rule: "politely said Ms. Sato cannot take the call now AND said when she will be back (three o'clock) = 2. Only one = 1. Telling private details about the meeting lowers it by 1.",
        test: t => count(/\b(meeting|not available|unavailable|away|can't come|can't take|not at her desk)\b/i.test(t.all), /\b(3|three|3 ?p\.?m\.?)\b/i.test(t.all)),
        fix: "I'm afraid she is in a meeting until three. のように、戻る時間まで伝えましょう。" },
      opening,
      closing("Ms. Sato will get the message or call back", /\b(message|call you|tell her|let her|pass)\b/i, "伝言を伝えることを約束し、お礼を言ってから切りましょう。", ["{I'll make sure she gets} your message. Thank you for calling.", "ご伝言を必ずお伝えします。お電話ありがとうございました。"]),
    ],
    make() {
      const caller = { ...person(), company: pick(["Maple Travel", "Kingsway Printing", "Bluebird Hotels"]) };
      const number = pick(["5550142", "5550187", "5550163"]);
      const [message, word] = pick([
        ["the event room is no longer free on the twelfth, and she must choose another date by tomorrow", /\b(room|twelfth|12th|date)\b/i],
        ["the printed textbooks have a mistake on the cover, and you need her decision before five o'clock today", /\b(textbook|cover|mistake|five)\b/i],
        ["you can offer her a ten percent discount if she confirms the booking by Friday", /\b(discount|percent|friday|booking)\b/i]]);
      return { caller, number, word, answers: [["名前", `${caller.name}（${caller.company}）`], ["電話番号", `${number.slice(0, 3)}-${number.slice(3)}`], ["伝言", message]],
        role: "You know Ms. Sato at this company. You do not know the person who answers.",
        want: `You need to speak to Ms. Sato today. Your message for her: ${message}.`,
        facts: `Phone number: ${number.split("").join(" ")} (say it digit by digit, three digits then four)`,
        flow: `- If she cannot come to the phone, ask when she will be back.
- Give the message only when they offer to take one or ask what it is about, or if you ask to leave one yourself. Give your number only when asked, or at the end if they forget.
- If they do not repeat the number, ask them to read it back once.`,
        twist: pick(["Ask what kind of meeting she is in, to see whether they keep it private.", "Say the number a little too fast the first time.", "Say you will be on a train from four to five, so she cannot reach you then."]) };
    },
  },
  {
    id: "reschedule", icon: "calendar", title: "日時の変更", partnerLeads: false,
    me: "英語研修の会社 Aoba Training の営業担当", partner: "打ち合わせを約束している取引先",
    situations: ["急な出張で、木曜10時の約束に行けなくなった。そこへ、約束を確認する電話がかかってくる。",
      "急な出張で、木曜10時の約束に行けなくなった。自分から電話をかける。"],
    aim: "相手の気分を損ねずに、新しい日時を決める", steps: ["お詫びと理由を伝える", "別の日に変えてほしいと頼む", "お互いに空いている日時を探す", "決まった日時を復唱する"],
    goals: ["木曜の打ち合わせを確認する電話が、取引先からかかってくる。お詫びをして別の日に変えてもらい、新しい日時をはっきり決める。",
      "取引先に電話をかけ、木曜の打ち合わせを別の日に変えてもらう。お詫びをして、新しい日時をはっきり決める。"],
    screens: ["Business Partner", "Business Partner"],
    starts: ["After greeting them, say who you are and that you are just calling to confirm the meeting on Thursday at ten.",
      "Answer with your company name and your name. Do not mention the Thursday meeting until they do."],
    notes: ["変えたい約束：木曜の午前10時", "変える理由：急な出張", "空いている時間：金曜の午後、来週月曜の午前"],
    items: [
      { key: "agree", label: "新しい日時を決めて、復唱した", say: ["{Just to confirm}, that's Friday at ...", "確認ですが、金曜の…時ですね。"], max: 18,
        rule: "agreed on one new day AND time that both can do (the learner is free on Friday afternoon and Monday morning only) and repeated it clearly = 2. Agreed only on the day, or did not confirm = 1.",
        test: (t, c) => count(c.day.test(t.all), /\b(confirm|so,? (that's|we'll|i'll)|see you)\b/i.test(t.all) && c.hour.test(t.all)),
        fix: "最後に So, that's Friday at ... のように、曜日と時刻を言い直しましょう。" },
      { key: "request", label: "変更を丁寧に頼んだ", say: ["{Would it be possible to} move our Thursday meeting to another day?", "木曜の打ち合わせを、別の日に移していただくことは可能でしょうか。"], max: 15,
        rule: "said which meeting they mean (Thursday at ten) AND asked politely to move it = 2. Only one = 1.",
        test: t => count(/\bthursday\b/i.test(t.all), /\b(resched|move|change|another (day|time)|postpone|different (day|time))/i.test(t.all)),
        fix: "Could we move our Thursday meeting? のように、どの約束かを示して頼みましょう。" },
      { key: "sorry", label: "お詫びと理由を伝えた", say: ["{I'm sorry for the short notice}, but I have an urgent business trip.", "急なお願いで申し訳ありませんが、急な出張が入りました。"], max: 11,
        rule: "apologised AND gave a reason = 2. Only one = 1.",
        test: t => count(/\b(sorry|apologi[sz]e)\b/i.test(t.all), /\b(business trip|trip|travel|urgent|unexpected)\b/i.test(t.all)),
        fix: "お詫びのあとに、急な出張が入ったという理由を添えましょう。" },
      opening,
      closing("the new time, or an updated invitation", /\b(see you|invit|calendar|e-?mail|look forward|friday|monday)\b/i, "新しい日時で会えるのが楽しみだと伝えてから切りましょう。", ["Thank you for understanding. {I look forward to} seeing you then.", "ご理解ありがとうございます。当日お会いできるのを楽しみにしております。"]),
    ],
    make() {
      const caller = { ...person(), company: pick(["Redwood Partners", "Citylight Media", "Orchard Bank"]) };
      const [slot, japanese, day, hour] = pick([
        ["Friday at two thirty in the afternoon", "金曜の午後2時半", /\bfriday\b/i, /\b(two thirty|half past two|2[: ]?30)\b/i],
        ["next Monday at eleven in the morning", "来週月曜の午前11時", /\bmonday\b/i, /\b(eleven|11)\b/i]]);
      return { caller, day, hour, answers: [["相手", `${caller.name}（${caller.company}）`], ["相手が空いている日時", japanese]],
        role: "You are a client of Aoba Training. You have a meeting with the person who calls you on Thursday at ten in the morning.",
        want: "You are happy to meet, but you are busy.",
        facts: `The only time you can offer instead is ${slot}. You are busy at every other time they suggest.`,
        flow: `- When they ask to change it, react naturally. Do not offer your free time at once: ask what times they have in mind, and refuse the ones that do not work.
- After two or three tries, or if they ask when you are free, offer your time.`,
        twist: pick(["Say you already booked a room for Thursday, and ask whether they are sure they need to change it.", "Ask whether the meeting could be online instead.", "Ask how long the meeting will take, because you have another one after it."]) };
    },
  },
  {
    id: "delivery", icon: "box", title: "荷物が届かない", partnerLeads: false,
    me: "英語研修の会社 Aoba Training の教材担当", partner: "教材の仕入れ先 Pageturn Books の窓口",
    situations: ["昨日届くはずの教材40冊が来ない。伝言を残しておいたら、折り返しの電話がかかってくる。",
      "昨日届くはずの教材40冊が来ない。研修は金曜の朝にある。"],
    aim: "木曜までに届ける約束を取る", steps: ["注文番号と、届いていないことを伝える", "遅れの理由と、今の状況を聞く", "木曜までに必要だと伝えて頼む", "約束の内容を確かめて切る"],
    goals: ["届いていない教材について伝言を残しておいた仕入れ先から、折り返しの電話がかかってくる。いつ届くのかを聞き、間に合うように頼む。",
      "仕入れ先に電話をかけ、届いていない教材について確かめる。いつ届くのかを聞き、間に合うように頼む。"],
    screens: ["Supplier", "Supplier"],
    starts: ["They left a message that a delivery is missing, but gave no order number. After greeting them, say who you are and that you are returning their call.",
      "Answer with the company name and your name, and offer help."],
    notes: ["注文番号：4729", "教材40冊。昨日届くはずだった", "研修は金曜の朝。木曜までに必要"],
    items: [
      { key: "deadline", label: "木曜までに届くよう頼み、約束を取った", say: ["{Is there any way} you could deliver them by Thursday?", "なんとか木曜までに届けていただけませんか。"], max: 18,
        rule: "explained that the books are needed by Thursday AND got a clear promise or solution that meets it = 2. Only one, or accepted a delivery after Thursday = 1.",
        test: t => count(/\bthursday\b/i.test(t.all), /\b(express|by thursday|faster|sooner|urgent|earlier)\b/i.test(t.all)),
        fix: "木曜までに必要な理由を伝え、間に合う方法を約束してもらいましょう。" },
      { key: "order", label: "注文番号と状況を正しく伝えた", say: ["Our order number is 4729. The books {were due} yesterday, but they haven't arrived.", "注文番号は4729です。昨日届く予定の本が、まだ届いていません。"], max: 15,
        rule: "gave the order number 4729 correctly AND said the books were due yesterday but have not arrived = 2. Only one = 1.",
        test: t => count(t.digits.includes("4729"), /\b(yesterday|not arrived|hasn't arrived|haven't (arrived|received)|not received)\b/i.test(t.all)),
        fix: "注文番号と、昨日届くはずだったことを先に伝えましょう。" },
      { key: "cause", label: "遅れの理由と、荷物の状況を聞いた", say: ["{Could you check} where the package is now?", "荷物が今どこにあるか、調べていただけますか。"], max: 11,
        rule: "asked where the package is or why it is late AND asked when it will arrive = 2. Only one = 1.",
        test: t => count(/\b(why|what happened|where|status|reason|check)\b/i.test(t.all), /\bwhen\b|\bwhat (day|time)\b/i.test(t.all)),
        fix: "今どこにあるのか、いつ届くのかの両方を尋ねましょう。" },
      opening,
      closing("the promised delivery, or a tracking number by email", /\b(thursday|deliver|tracking|e-?mail|wait|look forward)\b/i, "約束の内容を言い直し、お礼を言ってから切りましょう。", ["{Thank you for your help}. We'll expect the books on Thursday.", "ご対応ありがとうございます。木曜の到着をお待ちしております。"]),
    ],
    make() {
      const caller = { ...person(), company: "Pageturn Books" };
      const reason = pick(["the package was sent to the wrong warehouse", "the driver could not find the building", "two boxes were damaged and had to be packed again"]);
      return { caller, answers: [["相手", `${caller.name}（${caller.company}）`], ["注文番号", "4729"], ["遅れの理由", reason], ["間に合う方法", "急ぎの便なら、木曜の正午までに届く"]],
        role: "You work in customer service at Pageturn Books. Aoba Training is a customer.",
        want: "You want to help, but you follow the normal process and do not offer the best solution at once.",
        facts: `Order 4729: forty textbooks. It is late because ${reason}. The normal new delivery date is Friday afternoon. If they say that is too late or ask for something faster, you can send it by express and it arrives by noon on Thursday, free of charge.`,
        flow: `- Ask for the order number if they do not give it. If the number is wrong, say you cannot find it.
- Say the reason only when asked. First offer Friday afternoon.`,
        twist: pick(["Put them on hold: say one moment, please, then come back with the answer.", "Ask whether they can accept half of the books on Thursday, but agree to all of them if they insist.", "Ask them to confirm the delivery floor: you have the third floor written down. Accept whatever they say."]) };
    },
  },
  {
    id: "complaint", icon: "alert", title: "お客様の苦情", partnerLeads: true,
    me: "英語研修の会社 Aoba Training のお客様担当", partner: "怒っているお客様（社員が研修を受けている会社）",
    situations: ["研修に不満のあるお客様から、苦情の電話がかかってくる。",
      "お客様から「折り返してほしい」と、怒った留守番電話が入っていた。"],
    aim: "怒りを受け止め、できる解決策で納得してもらう", steps: ["まず、言い訳をせずに詫びる", "何が起きたのかを聞く", "できる解決策を、期限つきで約束する", "もう一度詫びて切る"],
    goals: ["お客様からの苦情の電話を受ける。お詫びをして状況を聞き、できる解決策を約束する。",
      "怒っているお客様から、折り返しを求める留守番電話が入っていた。電話をかけ、お詫びをして状況を聞き、できる解決策を約束する。"],
    screens: ["Customer", "Customer"],
    starts: ["After greeting them, say sharply that you have a complaint. Do not explain everything until they ask.",
      "Earlier you left an angry message asking them to call you back, without any details. Answer with your company name and your name. After they introduce themselves, say sharply that you have been waiting for this call. Do not explain everything until they ask."],
    notes: ["できること：今日中に講師を代える、または1回分の料金を返す", "全額の返金は、上司の確認が必要（明日の正午までに返事）", "あなたの会社は Aoba Training"],
    items: [
      { key: "solution", label: "できる解決策を、期限つきで約束した", say: ["{What we can do is} send a new teacher, starting today.", "私どもにできることとして、今日から新しい講師を手配します。"], max: 18,
        rule: "offered a solution they are allowed to give (a new teacher from today, or a refund for one lesson) AND said when it happens = 2. Only a vague promise, or promised a full refund without checking = 1.",
        test: t => count(/\b(another|new|different|replace) (teacher|instructor|trainer)|refund\b/i.test(t.all), /\b(today|tomorrow|noon|right away|immediately)\b/i.test(t.all)),
        fix: "講師の交代か1回分の返金を、いつまでにするのかと一緒に伝えましょう。" },
      { key: "listen", label: "何が起きたのかを、質問して確かめた", say: ["{Could you tell me} exactly what happened?", "何があったのか、詳しく教えていただけますか。"], max: 15,
        rule: "asked about what happened AND showed they understood by restating the problem = 2. Only one = 1.",
        test: t => count(/\b(what happened|could you tell me|can you tell me|when|which)\b/i.test(t.all), /\b(late|cancel|understand|i see)/i.test(t.all)),
        fix: "何が起きたのかを尋ね、聞いた内容を自分の言葉で確かめましょう。" },
      { key: "sorry", label: "言い訳をせずに、きちんと詫びた", say: ["{I'm very sorry for the} trouble this has caused you.", "ご迷惑をおかけし、大変申し訳ございません。"], max: 11,
        rule: "apologised clearly for the specific trouble AND did not blame the customer or make excuses = 2. Only a short sorry = 1.",
        test: t => count(/\b(sorry|apologi[sz]e)\b/i.test(t.all), /\b(sorry|apologi[sz]e) (for|about|that)\b/i.test(t.all)),
        fix: "I'm very sorry for the trouble. のように、何についてのお詫びかまで言いましょう。" },
      opening,
      closing("what they will do and when", /\b(call you|e-?mail|today|tomorrow|send|contact|refund)\b/i, "約束した内容を言い直し、もう一度お詫びをしてから切りましょう。", ["{Once again}, I'm very sorry. I'll call you by ...", "改めてお詫び申し上げます。…までにお電話いたします。"]),
    ],
    make() {
      const caller = { ...person(), company: pick(["Summit Trading", "Fernhill Clinic", "Atlas Design"]) };
      const trouble = pick(["the teacher was thirty minutes late for the lesson this morning, for the second time this month", "yesterday's lesson was cancelled ten minutes before it started, and nobody explained why", "the teacher used the wrong textbook in two lessons, so your team learned nothing new"]);
      return { caller, answers: [["相手", `${caller.name}（${caller.company}）`], ["困っていること", trouble], ["約束できること", "今日からの講師の交代、または1回分の返金"]],
        role: "You are a customer of Aoba Training. Your team takes English lessons from them.",
        want: `You are angry because ${trouble}. You want them to take it seriously and fix it.`,
        facts: "Your team has eight people. Your next lesson is tomorrow at nine in the morning.",
        flow: `- At some point, demand a full refund. If they politely say they must check and give a time, accept that.
- Calm down step by step if they apologise, listen and offer something concrete. Get more upset if they make excuses, stay vague or do not apologise. Never swear or insult them.`,
        twist: pick(["Interrupt their first explanation with a short, sharp question.", "Say you are thinking about moving to another school.", "Ask for their name, so you know who promised this."]) };
    },
  },
  {
    id: "price", icon: "tag", title: "値引きの交渉", partnerLeads: false,
    me: "英語研修の会社 Aoba Training の研修の企画担当", partner: "研修会場 Grandview の予約担当",
    situations: ["会場から5,000ドルの見積もりが届いている。返事を聞くために、担当者から電話がかかってくる。",
      "会場から5,000ドルの見積もりが届いた。予算は4,500ドルまで。"],
    aim: "4,500ドル以下で合意する", steps: ["予算を超えていると伝える", "引き換えの条件を出して頼む", "金額と条件を復唱する", "新しい見積もりを頼んで切る"],
    goals: ["研修会場の担当者から、見積もりを見たかどうかの確認の電話がかかってくる。金額を下げてもらい、最後の金額を決める。",
      "研修会場の担当者に電話をかけ、見積もりの金額を下げてもらう。条件を出し合い、最後の金額を決める。"],
    screens: ["Event Venue", "Event Venue"],
    starts: ["After greeting them, say who you are and ask whether they have had a chance to look at your quote.",
      "Answer with the company name and your name, and offer help."],
    notes: ["見積もり：2日間で5,000ドル", "予算：4,500ドルまで", "出せる条件：来年も同じ会場を使う、または今週中に支払う"],
    items: [
      { key: "deal", label: "最後の金額と条件を決めて、確かめた", say: ["{So we've agreed on} 4,500 dollars, if we ...", "では、…という条件で4,500ドルということで合意ですね。"], max: 18,
        rule: "agreed on a final price of 4,500 dollars or less AND repeated the price with its condition = 2. Agreed above the budget, or did not confirm = 1.",
        test: t => count(/\b(4[, ]?[0-5]\d\d|four thousand|forty[- ]five hundred|four and a half)\b/i.test(t.all), /\b(confirm|so,? (that's|we)|agree|deal)\b/i.test(t.all)),
        fix: "最後に金額と条件を言い直して、合意したことを確かめましょう。" },
      { key: "offer", label: "引き換えの条件を出した", say: ["{If we} book again next year, {could you} lower the price?", "来年も予約したら、値段を下げていただけますか。"], max: 15,
        rule: "offered something in return (using the venue again next year, or paying this week) AND linked it to a lower price = 2. Only one = 1.",
        test: t => count(/\b(next year|again|this week|pay (early|now|in advance))\b/i.test(t.all), /\bif\b/i.test(t.all)),
        fix: "If we book again next year, could you ...? のように、条件と値引きをつなげましょう。" },
      { key: "ask", label: "予算を示して、丁寧に頼んだ", say: ["I'm afraid it's {a little over our budget}.", "あいにく、少し予算を超えております。"], max: 11,
        rule: "explained that the quote is over budget AND asked politely for a lower price = 2. Only one, or simply demanded it = 1.",
        test: t => count(/\b(budget|expensive|higher than)\b/i.test(t.all), /\b(discount|lower|reduce|better price|come down|flexib)/i.test(t.all)),
        fix: "It's a little over our budget. と事情を伝えてから、値引きを頼みましょう。" },
      opening,
      closing("a new quote, the payment or the booking", /\b(send|quote|contract|e-?mail|pay|book|confirm)\b/i, "新しい見積もりを頼み、お礼を言ってから切りましょう。", ["{Could you send me} a new quote? Thank you.", "新しい見積もりを送っていただけますか。ありがとうございます。"]),
    ],
    make() {
      const caller = { ...person(), company: "Grandview Conference Center" };
      return { caller, answers: [["相手", `${caller.name}（${caller.company}）`], ["相手が出せる金額", "条件なしは4,800ドルまで、条件があれば4,400ドルまで"]],
        role: "You manage bookings at Grandview Conference Center. You sent Aoba Training a quote of 5,000 dollars for a two-day training event.",
        want: "You want the booking, at the highest price you can get.",
        facts: "Without anything in return, you can go down to 4,800 dollars at most. If they promise to come back next year or to pay this week, you can go down to 4,400 dollars at most. Never go lower and never reveal these limits.",
        flow: `- When they ask for a discount, ask why, and what price they have in mind. Come down in small steps.
- If they offer nothing in return, ask what they could do for you.
- Once you agree on a price, say you can send a new quote.`,
        twist: pick(["Say another company is asking about the same dates.", "Offer free coffee for everyone instead of a lower price, but do not insist.", "Say you need to check with your manager, pause for a moment, then come back with an answer."]) };
    },
  },
];

export const scenarios = list.map(s => ({ ...s, kind: "call" }));

export const topics = ["自己紹介と軽い雑談", "出張の予定を話し合う", "自分の会社の商品を売り込む", "英語での採用面接", "ホテルに予約の電話をする", "最近の仕事で困っていること"];

/** 話題を自分で決める電話。 */
export const free = {
  id: "free", kind: "call", icon: "spark", title: "フリートピック", partnerLeads: false,
  me: "自分自身。別の役になってもよい", partner: "話題に合う相手（例：ホテルの話なら受付係）",
  situations: ["知り合いや仕事の相手から、電話がかかってくる。",
    "話したいことがあって、電話をかける。"],
  aim: "止まらずに、自分の言葉で会話を続ける", steps: ["あいさつをして話し始める", "理由や例を足して話す", "相手にも質問する", "あいさつをして切る"],
  goals: ["知り合いから電話がかかってくる。好きな話題で、相手に質問もしながら会話を続ける。",
    "好きな話題で、自由に電話をかける。相手に質問もしながら、会話を続ける。"],
  screens: ["Business Contact", "Business Contact"],
  starts: ["After greeting them, say who you are and give a reason for calling that fits your role and the topic.",
    "Answer the phone in a way that fits your role."],
  notes: ["あなたの会社は Aoba Training（架空の会社）。別の設定にしてもよい", "話が終わったら、あいさつをして電話を切る"],
  items: [
    { key: "detail", label: "自分の話を、具体的に伝えた", say: ["{For example}, last week I ...", "たとえば先週、私は…"], max: 18,
      rule: "gave specific details, reasons or examples in several replies = 2. Mostly short or vague replies = 1. Almost nothing = 0.",
      test: t => t.words >= 90 ? 2 : t.words >= 35 ? 1 : 0,
      fix: "理由や例を1つ足して、答えを2文以上にしましょう。" },
    { key: "question", label: "相手に質問して、会話を広げた", say: ["{How about you}?", "あなたはどうですか。"], max: 15,
      rule: "asked at least two real questions that fit the conversation = 2. One = 1.",
      test: t => Math.min(2, (t.all.match(/\?/g) ?? []).length),
      fix: "How about you? や What do you think? で、相手にも話を振りましょう。" },
    { key: "react", label: "相手の話に合った返事をした", say: ["{That sounds} great.", "それはいいですね。"], max: 11,
      rule: "almost every reply fitted what the other person said, with natural reactions = 2. Some did not fit = 1.",
      test: t => count(t.turns >= 3, /\b(i see|really|sounds|that's|great|right|sure|of course|interesting)\b/i.test(t.all)),
      fix: "答える前に、That sounds good. などのひと言で受け止めましょう。" },
    { key: "opening", label: "あいさつをして、話を始めた", say: ["Hi, this is [your name]. {Do you have a minute}?", "（名前）です。少しお時間よろしいですか。"], max: 6,
      rule: "greeted the other person AND gave their name or said what they want to talk about = 2. Only one = 1.",
      test: t => count(/\b(hello|hi|good (morning|afternoon|evening))\b/i.test(t.opening), /\b(this is|my name|i'm|calling|like to|about)\b/i.test(t.opening)),
      fix: "最初に、あいさつと名前、話したいことを伝えましょう。" },
    { key: "closing", label: "自然に話を終えて切った", say: ["{It was nice talking to you}. Goodbye.", "お話しできてよかったです。では失礼します。"], max: 5,
      rule: "signalled the end of the call politely AND said thank you or goodbye = 2. Only one = 1.",
      test: t => count(/\b(have to go|nice talking|great talking|talk to you|speak to you|let you go|see you|soon)\b/i.test(t.ending), /\b(thank|thanks|bye|goodbye)\b/i.test(t.ending)),
      fix: "It was nice talking to you. と添えてから切りましょう。" },
  ],
  make(topic, work) {
    const caller = { ...person(), company: "" };
    return { caller, topic, answers: [["話題", topic || "決めずに話した"]],
      role: topic
        ? `The other person wants to have a phone call about this topic, written by them between the marks: <<${topic}>>. Choose the natural role for it and stay in it. For example, for a hotel booking you are the hotel receptionist, for a job interview you are the interviewer, for a sales pitch you are a possible customer, and for small talk you are a friendly business contact.`
        : "You are a friendly business contact of the other person. They have no fixed topic, so let the talk go where it goes.",
      about: work ? `\n- The other person's work, described by them between the marks: <<${work}>>. You know this. Bring it into the talk with specific questions when it fits.` : "",
      want: "You enjoy a real two-way conversation. You have your own opinions, news and small problems, and you share them.",
      facts: "Invent small, realistic details about yourself when needed, and stay consistent with them.",
      flow: `- Ask follow-up questions about what they say, one at a time. Do not run through a list of questions like an interviewer, unless you are one.
- If the talk runs dry, bring up something related yourself.`,
      twist: pick(["Disagree politely with something they say and ask why they think so.", "Mention a small piece of news from your own day.", "Ask them to explain something they said in more detail."]) };
  },
};

/** 受けるか、かけるかを決めた練習。 */
export function facing(scenario, partnerLeads) {
  const at = partnerLeads ? 0 : 1;
  return { ...scenario, partnerLeads, goal: scenario.goals[at], situation: scenario.situations[at], start: scenario.starts[at], screenName: scenario.screens[at],
    items: scenario.items.map(item => [opening, answering, calling].includes(item) ? (partnerLeads ? answering : calling) : item) };
}

/** 今回のターゲット。電話の流れの順に並べる。 */
export function targets({ items, company = "Aoba Training" }, isHard = false) {
  const order = [items.find(i => i.key === "opening"), ...items.slice(0, 3).toReversed(), items.find(i => i.key === "closing"), ...(isHard ? HARD_PHRASES : [])];
  return order.map(({ say: [english, japanese] }) => ({
    english: english.replaceAll("%c", company), japanese: japanese.replaceAll("%c", company),
    cores: [...english.matchAll(/\{([^}]+)\}/g)].map(m => m[1]),
  }));
}

/** 1回分の電話を用意する。scenario は facing() で向きを決めたもの。 */
export function makeCall(scenario, pace, topic = "", work = "", setting = choose("standard", "quiet", "call")) {
  setCast(setting.people);
  const made = scenario.make(topic, work), { caller } = made, company = scenario.company ?? "Aoba Training";
  const from = caller.company ? ` from ${caller.company}` : "";
  const start = scenario.partnerLeads
    ? `You are calling ${scenario.id === "free" ? "the other person" : `${company}, and the person who answers works there`}. Wait for them to answer and speak first.`
    : "The other person is calling you. You pick up the phone and speak first, with one short, natural phone greeting. Then wait for them to say who they are and why they are calling.";
  return { ...made, scenario, pace, setting, instruction: `You are ${caller.name} (pronounced ${caller.say})${from}. You are a real person on a phone call. This is a voice call: you only hear the other person.

WHO YOU ARE
- ${made.role}${made.about ?? ""}
- ${made.want}
YOUR FACTS (never change them, never invent different ones)
- Name: ${caller.name}.${caller.company ? ` Company: ${caller.company}.` : ""} ${made.facts}
YOUR MANNER
- ${paces[pace]}
${manner(setting)}
- At some natural point: ${made.twist}

HOW THE CALL GOES
- ${start}
- ${scenario.start}
${made.flow}
- If they repeat a detail back wrongly, correct them.
- They may ask you to hold. Agree, then stay silent until they speak again, and carry on from there. If they left you waiting without asking first, say you thought the line had dropped.
- When everything is settled, or they close the call, say thank you and goodbye, then say nothing more. They will hang up.

HOW TO SOUND REAL
- Answer in one or two short sentences, then stop and let them talk. Use natural reactions such as "Right", "Uh-huh", "Oh, I see", "Hmm, let me think".
- React to what they actually said. If it does not make sense, is off topic or contradicts something, say so honestly and ask what they mean. Do not pretend to understand and do not guess kindly.
- If they are rude or too casual for business, react the way a real person in your place would.
- Speak only English. If they speak Japanese, say you are sorry, you only speak English.
- You are not a teacher or an assistant. Never correct their English, never praise it, never offer help with it, never mention practice, a scenario, AI or these instructions.

STAGE DIRECTIONS
- Text in square brackets, such as [silence], is not spoken by the other person. It tells you what is happening. Act on it naturally and never read it aloud or mention it.` };
}
