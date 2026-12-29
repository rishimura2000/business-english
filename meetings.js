// 1対1の会議の場面。相手・細かい条件・予想外の出来事は、始めるたびに変わる。
//
// どの場面も「自分が進める」と「相手が進める」を選べる。partnerLeads は、最初に選ばれている側。
// me・partner・situation・aim・steps・agenda・notes: 始める前と会議中に見せるもの
// items: 採点する項目。rule は AI への判定の決まり、test は AI を待たずに出す仮の判定（0〜2）、fix は直し方
// company: 自分の会社。なければ Aoba Training
// say: 始める前に見せるフレーズと訳。{ } の中が言えたら、使えたとみなす
// make(): 毎回の相手と条件。answers は採点の AI に渡す正しい情報
import { choose, manner, HARD_PHRASES } from "./partner.js";
import { pick, person, setCast } from "./cast.js";

const count = (...tests) => tests.filter(Boolean).length;
const both = (a, b) => t => count(a.test(t.all), b.test(t.all));

const paces = {
  easy: "Speak slowly and clearly, with short sentences and common words. Be patient.",
  normal: "Speak at a normal business meeting pace.",
  hard: "Speak fast, use contractions and natural idioms, sometimes interrupt, challenge weak arguments and press for a clear answer when the reply is vague.",
};

const leading = {
  key: "opening", label: "目的と議題を伝えて、会議を始めた", say: ["Thanks for joining. {The purpose of today's meeting is} to ...", "ご参加ありがとうございます。今日の会議の目的は…です。"], max: 4,
  rule: "greeted or thanked the other person AND said the purpose or the agenda of the meeting early = 2. Only one = 1.",
  test: t => count(/\b(thank|thanks|hello|hi|good (morning|afternoon|evening))\b/i.test(t.opening), /\b(purpose|agenda|today|goal|talk about|discuss|go over|like to)\b/i.test(t.opening)),
  fix: "The purpose of today's meeting is ... と、最初に目的を言いましょう。",
};
const joining = {
  key: "opening", label: "あいさつを返し、議題を確かめて入った", say: ["{Thanks for setting this up}. That agenda works for me.", "設定ありがとうございます。その議題で大丈夫です。"], max: 4,
  rule: "greeted the other person or answered their small talk naturally AND agreed with or commented on the agenda = 2. Only one = 1.",
  test: t => count(/\b(thank|thanks|hello|hi|good|fine|great)\b/i.test(t.opening), /\b(agenda|sounds good|works for me|ready|let's|start|go ahead|sure)\b/i.test(t.opening)),
  fix: "あいさつのあとに That agenda works for me. と続けると、会議にすっと入れます。",
};
// 出だしの項目は、どちらが進めるか決まってから leading か joining に置き換える。
export const opening = { key: "opening" };
export const closing = {
  key: "closing", label: "決まったことを確認して終えた", say: ["{Let me recap}. I'll ... by Friday. Thank you for your time.", "まとめます。私が金曜までに…します。お時間ありがとうございました。"], max: 4,
  rule: "summed up what was decided or who does what by when AND said thank you or goodbye = 2. Only one = 1.",
  test: t => count(/\b(recap|sum up|summari[sz]e|next step|to confirm|so i'll|i'll|i will|you'll|we'll)\b/i.test(t.ending), /\b(thank|thanks|bye|goodbye|see you)\b/i.test(t.ending)),
  fix: "Let me recap. と言い、誰が・何を・いつまでにするかを確認してから終えましょう。",
};

const list = [
  {
    id: "m-progress", icon: "calendar", title: "進捗の報告", partnerLeads: true,
    me: "研修サイトを作り直すチームの担当者", partner: "海外本社のマネージャー",
    situation: "新しい研修サイトは、予定より1週間遅れている。週に1度の進捗会議で報告する。",
    aim: "遅れと対策を伝えて、新しい公開日の了承をもらう", steps: ["結論から、今の状況を言う", "遅れの理由と対策を話す", "新しい公開日を提案する"],
    agenda: [["Status update", "今の状況"], ["The delay and our plan", "遅れと対策"], ["New launch date", "新しい公開日"]],
    notes: ["デザインは完了。動画は12本のうち8本が完成", "遅れは1週間。理由は、外部の動画会社の人手不足", "対策：動画会社をもう1社追加した", "公開日は、5月10日から5月17日に変えたい"],
    items: [
      { key: "status", label: "結論から、今の状況を言った", say: ["{We're about a week behind} schedule.", "予定より1週間ほど遅れています。"], max: 13,
        rule: "said clearly and early that the project is one week behind AND gave a concrete figure on progress (design done, 8 of 12 videos) = 2. Only one = 1.",
        test: both(/\b(behind|late|delay|delayed)\b/i, /\b(eight|8|twelve|12|design)\b/i), fix: "We're about a week behind schedule. と結論を先に言い、数字を続けましょう。" },
      { key: "plan", label: "遅れの理由と対策を説明した", say: ["{To get back on track}, we've added a second video company.", "遅れを取り戻すため、動画会社をもう1社加えました。"], max: 11,
        rule: "explained the reason for the delay AND what has been done about it = 2. Only one = 1.",
        test: both(/\b(because|due to|reason|short of|not enough|staff)\b/i, /\b(second|another|added|back on track|catch up|more)\b/i), fix: "理由だけで終わらせず、To get back on track, ... と対策まで言いましょう。" },
      { key: "date", label: "新しい公開日を提案し、了承を求めた", say: ["{Would you be comfortable with} May 17th instead?", "代わりに5月17日でもよろしいでしょうか。"], max: 8,
        rule: "proposed May 17 AND asked for the manager's agreement = 2. Only one = 1.",
        test: both(/\b(17|seventeen)/i, /\b(would|could|is that|are you|okay|comfortable|agree)\b/i), fix: "Would you be comfortable with May 17th? と、日付を示して了承を求めましょう。" },
      opening, closing,
    ],
    make: () => ({ caller: { ...person(), company: "" }, answers: [["遅れ", "1週間。公開日を5月10日から17日へ"], ["進み具合", "デザイン完了、動画は12本中8本"], ["対策", "動画会社を1社追加"]],
      role: "You are a manager at the head office. The other person leads the project to rebuild the company's online training site.",
      want: "You want to know honestly whether the site will open on May 10. You do not know yet about any delay, and you need a date you can report to your director.",
      facts: "The planned launch date is May 10. You can accept May 17 if there is a clear reason and a plan. You cannot accept anything later than May 20.",
      flow: "- Ask how the project is going, then ask what is behind any vague answer.\n- When you hear about the delay, ask why nobody told you sooner, and how they can be sure of the new date.",
      twist: pick(["Ask whether the site could open on May 10 with only part of the videos.", "Ask how much the second video company costs. If they do not know, ask when they can tell you.", "Mishear seventeen as seventy and look for confirmation."]) }),
  },
  {
    id: "m-proposal", icon: "spark", title: "提案の説明", partnerLeads: false,
    me: "英語研修の会社 Aoba Training の営業担当", partner: "食品会社の人事マネージャー",
    situation: "社員30人向けの英語研修を提案する会議。相手は、いそがしい社員が続けられるか心配している。",
    aim: "良さを伝えて、3か月のお試しを決めてもらう", steps: ["相手の困りごとを確かめる", "提案の良い点を2つ話す", "お試しを提案する"],
    agenda: [["Your current needs", "今の困りごと"], ["Our proposal", "提案の中身"], ["Next steps", "次にすること"]],
    notes: ["1回25分のオンライン研修。朝7時から夜10時まで選べる", "受講者の92%が、最後まで続けた", "料金は、1人あたり月80ドル", "3か月のお試しは10人から。解約はいつでもできる"],
    items: [
      { key: "benefit", label: "提案の良い点を、相手の事情に結び付けた", say: ["{This means} your team can study before work.", "つまり、皆さんは始業前に学べます。"], max: 13,
        rule: "explained at least two concrete benefits AND linked one to the other person's problem of busy staff = 2. Only one = 1.",
        test: both(/\b(25|twenty|online|92|ninety|percent|morning|night|evening)\b/i, /\b(this means|so your|busy|your (team|staff|people|employees))\b/i), fix: "特長のあとに This means your team can ... と、相手にとっての良さを言いましょう。" },
      { key: "need", label: "相手の困りごとを先に聞いた", say: ["{What's your biggest concern} about training?", "研修について、いちばん心配なのは何ですか。"], max: 11,
        rule: "asked about the other person's needs or concerns AND responded to the answer = 2. Only one = 1.",
        test: both(/\b(what|how|could you tell|concern|need)\b[^.]*\?/i, /\b(i see|i understand|makes sense|that's why|good point|right)\b/i), fix: "説明の前に What's your biggest concern? と聞きましょう。" },
      { key: "trial", label: "3か月のお試しを提案した", say: ["{How about starting with} a three-month trial?", "3か月のお試しから始めるのはいかがですか。"], max: 8,
        rule: "proposed the three-month trial AND gave its terms (ten people, or cancel any time, or price) = 2. Only one = 1.",
        test: both(/\b(trial|three.months?|3.months?)\b/i, /\b(ten|10|cancel|80|eighty)\b/i), fix: "How about starting with a three-month trial? と、小さく始める案を出しましょう。" },
      opening, closing,
    ],
    make: () => ({ caller: { ...person(), company: pick(["Harbour Foods", "Greenfield Kitchen", "Lotus Foods"]) }, answers: [["お試し", "3か月、10人から、解約自由"], ["料金", "1人月80ドル"], ["継続率", "92%"]],
      role: "You are the HR manager of a food company with thirty employees who need English.",
      want: "You are interested but careful. The last training failed because busy staff stopped attending after a month. You want to avoid that.",
      facts: "Budget: up to 100 dollars per person per month. You can agree to a small trial today, but a full contract needs your director.",
      flow: "- Explain the failed training only when they ask about your needs or concerns.\n- Ask why this would be different, and what it costs.\n- Agree to a trial only if they propose one and explain the terms.",
      twist: pick(["Say another company is cheaper, at sixty dollars.", "Ask what happens if someone misses a lesson. Accept any sensible answer.", "Ask them to explain the result figure: ninety-two percent of what?"]) }),
  },
  {
    id: "m-objection", icon: "question", title: "反対意見への対応", partnerLeads: true,
    me: "週2日の在宅勤務を提案した、人事の担当者", partner: "在宅勤務に反対の、営業部長",
    situation: "営業部でも在宅勤務を試したい。部長は「チームの動きが遅くなる」と反対している。",
    aim: "相手の心配を受け止めて、1か月の試行に合意する", steps: ["心配をまず受け止める", "理由と数字で意見を言う", "小さく試す案を出す"],
    agenda: [["Your concerns", "部長の心配"], ["Results from other teams", "ほかの部の結果"], ["A way forward", "進め方"]],
    notes: ["ほかの2つの部では、半年試して残業が15%減った", "お客様からの苦情は増えていない", "案：火曜と木曜だけ、1か月試す", "問題があれば、すぐに元へ戻す"],
    items: [
      { key: "opinion", label: "意見を、理由と一緒に言った", say: ["{I see it differently}, because overtime went down by 15 percent.", "私の見方は違います。残業が15%減ったからです。"], max: 13,
        rule: "stated their own opinion clearly AND supported it with a concrete reason or result (overtime down 15 percent, no more complaints) = 2. Only one = 1.",
        test: both(/\b(i think|i believe|in my (opinion|view)|differently|i feel)\b/i, /\b(because|15|fifteen|percent|overtime|complaints?)\b/i), fix: "I see it differently, because ... と、意見と理由を1文で言いましょう。" },
      { key: "accept", label: "反論する前に、相手の心配を受け止めた", say: ["{I understand your concern} about speed.", "速さへのご心配は、よくわかります。"], max: 11,
        rule: "acknowledged the concern before disagreeing AND named or asked about what exactly worries them = 2. Only one = 1.",
        test: both(/\b(understand|see your point|good point|fair|concern)\b/i, /\b(speed|slow|team|what (exactly|worries)|worried|customers?|clients?)\b/i), fix: "But の前に I understand your concern about ... と受け止めましょう。" },
      { key: "compromise", label: "小さく試す案で、合意を求めた", say: ["{What if we try it} for just one month?", "1か月だけ試してみるのはどうでしょう。"], max: 8,
        rule: "proposed a limited trial AND gave its limits (one month, two days a week, or stop if there is a problem) = 2. Only one = 1.",
        test: both(/\b(what if|try|trial|test|how about)\b/i, /\b(one month|a month|tuesday|thursday|two days|stop|go back)\b/i), fix: "What if we try it for one month? と、期限つきの案を出しましょう。" },
      opening, closing,
    ],
    make: () => ({ caller: { ...person(), company: "" }, answers: [["ほかの部の結果", "残業15%減、苦情は増えず"], ["案", "火・木に1か月試す"]],
      role: "You are the head of sales in the same company. The other person works in HR and suggested two days of working from home for your team.",
      want: "You are against it. You fear slower replies to customers and weaker teamwork. You respect good arguments and can change your mind.",
      facts: "Your team has fourteen people. Mondays and Fridays are the busiest days, so you will never accept those days at home.",
      flow: "- Say plainly that you do not think this will work for sales.\n- Do not give in at the first answer. Raise two separate worries.\n- Accept a short trial if they took your worry seriously and offered a way to stop.",
      twist: pick(["Say the other teams never talk to customers, so their results mean little.", "Interrupt them once while they explain, then apologise and let them go on.", "Ask how they would measure whether the trial works."]) }),
  },
  {
    id: "m-terms", icon: "tag", title: "条件のすり合わせ", partnerLeads: true,
    me: "教材の印刷を発注する、Aoba Training の担当者", partner: "印刷会社の営業担当",
    situation: "教材500冊の見積もりが届いた。予算より高く、納期も遅い。条件を話し合う。",
    aim: "予算の4,500ドルと、6月1日の納品に近づける", steps: ["問題点を具体的に伝える", "こちらが譲れることを出す", "合意した条件を復唱する"],
    agenda: [["Price", "価格"], ["Delivery date", "納期"], ["Final terms", "最終の条件"]],
    notes: ["見積もりは5,200ドル。納品は6月10日", "予算は4,500ドル。どうしても必要なら4,700ドルまで", "6月1日までに300冊あれば、足りる", "来年も注文する予定がある"],
    items: [
      { key: "trade", label: "条件を付けて、交渉した", say: ["{If we order again next year}, could you lower the price?", "来年も注文したら、価格を下げていただけますか。"], max: 13,
        rule: "asked for a better price or date AND offered something in return (order next year, or split delivery) = 2. Only one = 1.",
        test: both(/\b(lower|discount|reduce|earlier|sooner|price|budget)\b/i, /\b(if (we|you)|next year|in return|300|three hundred|split)\b/i), fix: "If we ..., could you ...? と、引き換えの条件を付けて頼みましょう。" },
      { key: "gap", label: "予算と納期の差を、数字で伝えた", say: ["{Our budget is} 4,500 dollars, so there's a gap.", "予算は4,500ドルなので、差があります。"], max: 11,
        rule: "stated the budget AND the needed delivery date in concrete terms = 2. Only one = 1.",
        test: both(/\b(4,?500|forty.?five hundred|four thousand five hundred|budget)\b/i, /\bjune (1|first|1st)\b|\b(first of june|1st)\b/i), fix: "Our budget is ... と We need them by ... を、数字で言いましょう。" },
      { key: "agree", label: "最後の条件を、数字で確かめた", say: ["{Just to confirm}, it's 500 copies for 4,700 dollars.", "確認ですが、500冊で4,700ドルですね。"], max: 8,
        rule: "repeated the agreed price AND the agreed delivery date correctly = 2. Only one, or with a mistake = 1.",
        test: both(/\b(confirm|so (it's|we|that's)|agreed|is that right)\b/i, /\b(june|hundred|thousand|dollars|\d,?\d{3})\b/i), fix: "Just to confirm, ... と、価格と納期を最後に復唱しましょう。" },
      opening, closing,
    ],
    make: () => ({ caller: { ...person(), company: pick(["Kingsway Printing", "Bluebird Press"]) }, answers: [["見積もり", "5,200ドル、6月10日"], ["相手が出せる条件", "4,700ドルまで。6月1日は300冊まで"]],
      role: "You are the sales contact of a printing company. You sent a quote for 500 textbooks: 5,200 dollars, delivery on June 10.",
      want: "You want this order at a good price, and you like customers who come back.",
      facts: "Lowest price: 4,700 dollars, only with something in return, such as another order next year. By June 1 you can deliver at most 300 copies, and the other 200 on June 10.",
      flow: "- Ask what they think of the quote.\n- Come down in small steps. If they offer nothing in return, ask what they could do for you.\n- Do not mention the split delivery unless they press for June 1.",
      twist: pick(["Offer cheaper paper to save 300 dollars, and ask what they think.", "Say you must check the June 1 date with your factory, pause, then come back with the answer.", "Say the price is only valid until Friday."]) }),
  },
  {
    id: "m-trouble", icon: "alert", title: "トラブルの報告", partnerLeads: false,
    me: "申込サイトを運営する、Aoba Training の担当者", partner: "サイトで社員の申込をしている、取引先の担当者",
    situation: "昨日、申込サイトが2時間止まり、相手の会社の15人が申込めなかった。説明の会議を開く。",
    aim: "お詫びと原因、再発防止を伝えて、信頼を取り戻す", steps: ["最初に、はっきりお詫びする", "何が起きたかを順に話す", "今後の対策と期限を約束する"],
    agenda: [["What happened", "起きたこと"], ["What we did", "対応したこと"], ["How we'll prevent it", "再発防止"]],
    notes: ["止まったのは、昨日の午後2時から4時", "原因は、更新作業のミス。個人情報は漏れていない", "15人の申込は、締め切りを金曜まで延ばした", "今後、更新は夜だけ。来週月曜までに報告書を送る"],
    items: [
      { key: "facts", label: "起きたことと原因を、順に説明した", say: ["{Here's what happened}. The site went down at two.", "経緯をご説明します。2時にサイトが止まりました。"], max: 13,
        rule: "said what happened with the time or length AND gave the cause (a mistake during an update) = 2. Only one = 1.",
        test: both(/\b(two|2|four|4|hours?|down|stopped)\b/i, /\b(because|cause|caused|update|mistake|error)\b/i), fix: "Here's what happened. と切り出し、時刻と原因を順に話しましょう。" },
      { key: "prevent", label: "再発防止と期限を約束した", say: ["{To prevent this from happening again}, we'll update only at night.", "再発を防ぐため、更新は夜だけにします。"], max: 11,
        rule: "explained a concrete measure to prevent it AND gave a deadline (report by next Monday, or applications until Friday) = 2. Only one = 1.",
        test: both(/\b(prevent|again|only at night|from now on|make sure)\b/i, /\b(monday|friday|by |report)\b/i), fix: "To prevent this from happening again, ... と、対策と期限を言いましょう。" },
      { key: "sorry", label: "言い訳の前に、お詫びをした", say: ["{I'm very sorry for the trouble} this caused your team.", "皆さんにご迷惑をおかけし、大変申し訳ございません。"], max: 8,
        rule: "apologised clearly before explaining AND showed they understand the effect on the other company = 2. Only one = 1.",
        test: t => count(/\b(sorry|apologi[sz]e|apologies)\b/i.test(t.opening), /\b(your (team|staff|people|employees)|trouble|inconvenience|15|fifteen)\b/i.test(t.all)), fix: "説明の前に I'm very sorry for the trouble this caused. と言いましょう。" },
      opening, closing,
    ],
    make: () => ({ caller: { ...person(), company: pick(["Northgate Logistics", "Maple Travel"]) }, answers: [["停止", "昨日14時〜16時"], ["原因", "更新作業のミス。情報漏れなし"], ["対応", "締め切りを金曜まで延長、月曜までに報告書"]],
      role: "Your company uses the other person's website to sign staff up for training. Yesterday fifteen of your people could not sign up because the site was down.",
      want: "You are upset but polite. You want to know what happened, whether your staff's data is safe, and whether it will happen again.",
      facts: "Your own manager asked you for an explanation in writing by Tuesday. The old deadline for signing up was yesterday.",
      flow: "- If they do not apologise early, say your people wasted an afternoon.\n- Ask whether any personal data was lost, and what happens to the fifteen people.\n- Calm down once they give a clear cause, a measure and a date.",
      twist: pick(["Say this is the second problem this year.", "Ask who checks the updates before they go live.", "Ask whether you will get a discount for the trouble. Accept it if they say they will check and tell you by a date."]) }),
  },
  {
    id: "m-hearing", icon: "chat", title: "要望の聞き取り", partnerLeads: false,
    me: "研修プログラムを作る、Aoba Training の企画担当", partner: "新しい研修を頼みたい、IT企業の人",
    situation: "初めてのお客様との最初の会議。どんな研修が必要なのか、まだ何もわかっていない。",
    aim: "目的・人数・時期・予算を聞き出す", steps: ["目的を、広い質問で聞く", "人数・時期・予算を聞く", "聞いたことを言い直して確かめる"],
    agenda: [["Your goals", "研修の目的"], ["People, dates and budget", "人数・時期・予算"], ["Next steps", "次にすること"]],
    notes: ["聞くこと：目的、人数、始めたい時期、予算", "提案書は、1週間で送れる", "ここで料金を約束しない"],
    items: [
      { key: "goal", label: "研修の目的を、掘り下げて聞いた", say: ["{Could you tell me more about} your goals?", "目的について、もう少し詳しく教えていただけますか。"], max: 13,
        rule: "asked an open question about the goal AND a follow-up question on the answer = 2. Only one = 1.",
        test: t => count(/\b(goal|purpose|why|tell me (more )?about|hope to|achieve|problem)\b/i.test(t.all), (t.all.match(/\?/g) ?? []).length >= 3), fix: "Could you tell me more about ...? と、もう一歩深く聞きましょう。" },
      { key: "details", label: "人数・時期・予算を聞いた", say: ["{Do you have a budget in mind}?", "ご予算のお考えはありますか。"], max: 11,
        rule: "found out at least three of: how many people, start date, budget, length = 2. One or two = 1.",
        test: t => Math.min(2, Math.floor((count(/\bhow many\b/i.test(t.all), /\b(when|start)\b/i.test(t.all), /\bbudget\b/i.test(t.all)) + 1) / 2)), fix: "How many people ...? When ...? Do you have a budget in mind? と、3つとも聞きましょう。" },
      { key: "check", label: "聞いたことを言い直して確かめた", say: ["{So if I understand correctly}, you need ...", "私の理解が正しければ、…が必要なのですね。"], max: 8,
        rule: "repeated the main points in their own words correctly AND asked if that is right = 2. Only one, or with a mistake = 1.",
        test: both(/\b(so,? (you|if)|understand|let me (confirm|check|repeat))\b/i, /\b(correct|right|correctly)\b/i), fix: "So if I understand correctly, ... と、自分の言葉で言い直しましょう。" },
      opening, closing,
    ],
    make() {
      const [need, size, date, money] = pick([["Engineers must explain technical problems to clients abroad, and two projects went wrong because of misunderstandings", "eighteen engineers", "the beginning of September", "20,000 dollars"], ["Team leaders must run weekly meetings with a new office in Singapore, and now they stay silent", "ten team leaders", "the middle of July", "12,000 dollars"], ["The support team moves to English chat and calls, and they are afraid of angry customers", "twenty-four support staff", "October", "25,000 dollars"]]);
      return { caller: { ...person(), company: pick(["Lotus Software", "Brightwave Systems"]) }, answers: [["目的", need], ["人数", size], ["時期", date], ["予算", money]],
        role: "You are a manager at an IT company. This is your first meeting with this training company.",
        want: "You need training for your staff, but you explain it badly at first. You only say your people need better English.",
        facts: `The real reason: ${need}. People: ${size}. Start: ${date}. Budget: about ${money}.`,
        flow: "- Give the real reason only when they ask an open or follow-up question about your goals.\n- Give the number of people, the start date and the budget only when asked for each.\n- If they repeat something back wrongly, correct them.",
        twist: pick(["Ask for a price right away. If they cannot say, ask when you will know.", "Say you are not sure whether online or classroom training is better, and ask what they need to know to decide.", "Change the number of people by two in the middle of the meeting."]) };
    },
  },
  {
    id: "m-oneonone", icon: "people", title: "上司との1on1", partnerLeads: true,
    me: "入社3年目のチームメンバー", partner: "海外出身の新しい上司",
    situation: "月に1度の1on1。最近、仕事が増えすぎている。海外の仕事もやってみたい。",
    aim: "困りごとを相談し、次の挑戦を約束してもらう", steps: ["最近の成果を1つ話す", "困りごとと、頼みたいことを言う", "やってみたい仕事を伝える"],
    agenda: [["How things are going", "最近の様子"], ["Workload", "仕事の量"], ["Your next goal", "次の目標"]],
    notes: ["成果：先月、新しいお客様を2社担当した", "困りごと：週10時間の残業。月次報告に毎週5時間かかる", "頼みたいこと：報告の作業を、誰かと分担したい", "やってみたい仕事：海外のお客様の担当"],
    items: [
      { key: "ask", label: "困りごとと、頼みたいことを具体的に言った", say: ["{I'd like your support with} the monthly report.", "月次報告について、助けていただきたいです。"], max: 13,
        rule: "explained the workload problem with a concrete detail AND asked for a specific kind of help = 2. Only one = 1.",
        test: both(/\b(overtime|hours|workload|too much|busy|report)\b/i, /\b(support|help|share|could (you|we|someone)|would it be possible)\b/i), fix: "I'm busy. で止めず、I'd like your support with ... と頼みたいことまで言いましょう。" },
      { key: "goal", label: "やってみたい仕事と理由を伝えた", say: ["{I'd love the chance to} work with overseas clients.", "海外のお客様と仕事をする機会をいただきたいです。"], max: 11,
        rule: "said what they want to do next AND gave a reason or what they will do to prepare = 2. Only one = 1.",
        test: both(/\b(overseas|international|abroad|global)\b/i, /\b(because|so that|i can|experience|learn|improve)\b/i), fix: "I'd love the chance to ... because ... と、理由も添えましょう。" },
      { key: "result", label: "自分の成果を、具体的に話した", say: ["{One thing I'm proud of} is winning two new clients.", "誇りに思うことの1つは、新しいお客様2社です。"], max: 8,
        rule: "named a concrete achievement AND their own part in it or its effect = 2. Only one = 1.",
        test: both(/\b(two|2|new) (new )?(clients?|customers?|accounts?)\b/i, /\b(proud|i (managed|handled|won|took|worked|led)|went well)\b/i), fix: "謙遜しすぎず、One thing I'm proud of is ... と成果を言いましょう。" },
      opening, closing,
    ],
    make: () => ({ caller: { ...person(), company: "" }, answers: [["成果", "新しいお客様2社"], ["困りごと", "週10時間の残業、報告に毎週5時間"], ["希望", "海外のお客様の担当"]],
      role: "You became the other person's boss two months ago. This is your monthly one-on-one.",
      want: "You want to know how they really feel, what blocks them, and what they want to do next. You are friendly and direct.",
      facts: "A colleague, Ms. Mori, has time to take half of the report work. A project with a client in Singapore starts in two months and needs one more person.",
      flow: "- Ask open questions, one at a time. If they only say everything is fine, ask what takes most of their time.\n- Mention Ms. Mori or the Singapore project only after they ask for help or name their goal.",
      twist: pick(["Ask what you, as their boss, could do better. Be ready for a careful answer.", "Ask which of their tasks they would stop doing, if they could choose one.", "Ask how confident they are about speaking English with clients, and why."]) }),
  },
  {
    id: "m-priority", icon: "note", title: "優先順位の相談", partnerLeads: false,
    me: "2つの急ぎの仕事を抱えた担当者", partner: "一緒に仕事をしている、海外チームのリーダー",
    situation: "今週は、新商品の資料と顧客アンケートの集計が重なった。両方は終わらない。",
    aim: "どちらを先にするか決め、残りの期限を延ばす", steps: ["両方は無理だと、はっきり言う", "選択肢を比べて、おすすめを言う", "残りの新しい期限を決める"],
    agenda: [["This week's workload", "今週の仕事"], ["Options", "選択肢"], ["New deadlines", "新しい期限"]],
    notes: ["新商品の資料：金曜締め切り。あと2日分の作業", "アンケートの集計：金曜締め切り。あと3日分の作業", "今日は水曜。使えるのは、あと3日", "おすすめ：資料を先に出し、集計は来週水曜にする"],
    items: [
      { key: "recommend", label: "おすすめの案を、理由と一緒に言った", say: ["{I'd recommend doing} the product slides first.", "新商品の資料を先にすることをおすすめします。"], max: 13,
        rule: "recommended which task to do first AND gave a reason = 2. Only one = 1.",
        test: both(/\b(recommend|suggest|first|priority|prioriti[sz]e)\b/i, /\b(because|since|so (we|that)|only takes|reason)\b/i), fix: "どうしましょう？と聞くだけでなく、I'd recommend ... because ... と自分の案を出しましょう。" },
      { key: "limit", label: "両方は間に合わないと、根拠と一緒に伝えた", say: ["{I won't be able to finish both} by Friday.", "金曜までに両方を終えるのは難しいです。"], max: 11,
        rule: "said clearly that both cannot be done by Friday AND explained the time needed (two days and three days, three days left) = 2. Only one = 1.",
        test: both(/\b(both|can't|cannot|won't|not (be )?able|impossible|difficult)\b/i, /\b(two|2|three|3|five|5) (more )?days?\b/i), fix: "I won't be able to finish both by Friday. と言い、必要な日数を続けましょう。" },
      { key: "deadline", label: "残りの新しい期限を決めた", say: ["{Could we move the deadline to} next Wednesday?", "締め切りを来週水曜にできますか。"], max: 8,
        rule: "asked to move the other deadline AND agreed on a concrete new day = 2. Only one = 1.",
        test: both(/\b(move|extend|push|deadline|postpone)\b/i, /\b(monday|tuesday|wednesday|next week)\b/i), fix: "Could we move the deadline to next Wednesday? と、曜日を出して頼みましょう。" },
      opening, closing,
    ],
    make: () => ({ caller: { ...person(), company: "" }, answers: [["必要な作業", "資料2日、集計3日。残り3日"], ["案", "資料を先に。集計は来週水曜"]],
      role: "You lead a team in another office. The other person is preparing two things for you: slides for a new product and a summary of a customer survey. Both are due on Friday. Today is Wednesday.",
      want: "You hoped to get both on Friday. You did not know there was a problem.",
      facts: "The slides are for a client meeting next Monday. The survey summary is for an internal meeting next Thursday, so it could wait until Wednesday, but you say this only when they ask about moving it.",
      flow: "- First ask whether they could not simply work faster or do both.\n- Ask which one they would do first, and why.\n- Accept a new deadline if they name a day.",
      twist: pick(["Offer a colleague's help for one day and ask what that person should do.", "Ask for a rough version of the survey numbers by Friday.", "Suggest doing the survey first, and see how they react."]) }),
  },
  {
    id: "m-budget", icon: "check", title: "予算の承認", partnerLeads: false,
    me: "社内の企画担当", partner: "費用に厳しい、海外出身の部長",
    situation: "オンライン会議用の新しいソフトを、チームに入れたい。費用の承認をもらう必要がある。",
    aim: "効果を数字で示し、試しに使う許可をもらう", steps: ["必要な金額を、最初に言う", "どれだけ得になるかを、数字で示す", "断られたら、小さく始める案を出す"],
    agenda: [["The request", "お願いの内容"], ["Costs and benefits", "費用と効果"], ["Decision", "決定"]],
    notes: ["お願い：新しい会議ソフト。1年で6,000ドル", "困りごと：議事録づくりに、チームで毎月40時間かかる", "効果：議事録が自動になり、30時間減る", "小さく始める案：5人で3か月、750ドル"],
    items: [
      { key: "benefit", label: "効果を、数字で示した", say: ["{It would save us} thirty hours a month.", "毎月30時間を減らせます。"], max: 13,
        rule: "explained the current problem (forty hours a month on minutes) AND the saving with a correct number (thirty hours a month) = 2. Only one, or no numbers = 1.",
        test: both(/\b(forty|40|minutes|notes|too much time|takes)\b/i, /\b(save|reduce|cut)\b.*\b(thirty|30)\b|\b(thirty|30) hours\b/i), fix: "便利です、で終わらせず、It would save us thirty hours a month. と数字で言いましょう。" },
      { key: "trial", label: "小さく始める案を出して、承認をもらった", say: ["{Could we start with} a three-month trial for five people?", "5人で3か月のお試しから始められますか。"], max: 11,
        rule: "offered a smaller start (five people, three months or 750 dollars) AND got a clear yes or a clear condition = 2. Only one = 1.",
        test: both(/\b(trial|start (with|small)|five people|three months|pilot)\b/i, /\b(approve|approval|go ahead|agree|decision|thank you for)\b/i), fix: "断られたら引き下がらず、Could we start with a trial? と小さい案を出しましょう。" },
      { key: "request", label: "必要な金額と目的を、最初にはっきり言った", say: ["{I'd like to ask for your approval} for a new tool.", "新しいソフトの承認をお願いしたいです。"], max: 8,
        rule: "said clearly what they want approved AND how much it costs (6,000 dollars a year) = 2. Only one = 1.",
        test: both(/\b(approv(al|e)|ask for|request|would like|i'd like)\b/i, /\b(6[, ]?000|six thousand)\b/i), fix: "背景から話さず、I'd like to ask for your approval for ... と、お願いと金額を先に言いましょう。" },
      opening, closing,
    ],
    make: () => ({ caller: { ...person(), company: "" }, answers: [["費用", "1年で6,000ドル"], ["効果", "毎月40時間のうち、30時間減る"], ["小さく始める案", "5人・3か月・750ドル"]],
      role: "You are the head of the department. The other person works for you and wants money for something.",
      want: "You want to keep costs down this year. You say yes only when you see clear numbers.",
      facts: "You can approve up to 1,000 dollars by yourself today. Anything above that needs the finance team and takes a month. You say this only when they ask, or when the full amount is discussed.",
      flow: "- Ask how much it costs and what problem it solves.\n- Say no to the full amount at first, and explain that it is too much for this year.\n- If they offer a smaller start under 1,000 dollars with a clear goal, approve it and ask when they will report the result.",
      twist: pick(["Ask why the free tool you already have is not enough.", "Ask how they will measure whether the trial worked.", "Say another team bought a tool last year and nobody used it."]) }),
  },
];

export const scenarios = list.map(s => ({ ...s, kind: "meeting" }));

export const topics = ["海外チームとの顔合わせ", "新しい企画の相談", "自分の会社の商品を紹介する", "予算の相談", "出張の報告", "最近の仕事で困っていること"];

/** 議題を自分で決める会議。 */
export const free = {
  id: "m-free", kind: "meeting", icon: "spark", title: "フリートピック", partnerLeads: false,
  me: "自分自身。別の役になってもよい", partner: "話題に合う相手（例：企画の相談なら同僚）",
  situation: "話したいことを自分で決めて、1対1の会議をする。",
  aim: "自分の意見を、理由を付けて話し続ける", steps: ["話したいことを最初に伝える", "理由や例を足して話す", "相手の意見も聞く"],
  agenda: [["Your topic", "話したいこと"], ["Ideas and opinions", "意見の交換"], ["Next steps", "次にすること"]],
  notes: ["あなたの会社は Aoba Training（架空の会社）。別の設定にしてもよい"],
  items: [
    { key: "detail", label: "自分の意見を、理由や例と一緒に言った", say: ["{The main reason is} that it saves time.", "いちばんの理由は、時間が減ることです。"], max: 13,
      rule: "gave opinions with specific reasons, details or examples in several replies = 2. Mostly short or vague replies = 1. Almost nothing = 0.",
      test: t => t.words >= 90 ? 2 : t.words >= 35 ? 1 : 0, fix: "The main reason is ... と、答えに理由を1つ足しましょう。" },
    { key: "question", label: "相手の意見を聞いた", say: ["{What are your thoughts on} this?", "これについて、どう思われますか。"], max: 11,
      rule: "asked at least two real questions that fit the discussion = 2. One = 1.",
      test: t => Math.min(2, (t.all.match(/\?/g) ?? []).length), fix: "What are your thoughts? で、相手にも話を振りましょう。" },
    { key: "react", label: "相手の話を受け止めて、つなげた", say: ["{That's a good point}. I'd add that ...", "いい指摘ですね。付け加えると…"], max: 8,
      rule: "almost every reply fitted what the other person said, with natural reactions = 2. Some did not fit = 1.",
      test: t => count(t.turns >= 3, /\b(i see|good point|sounds|that's|great|right|sure|agree|interesting)\b/i.test(t.all)), fix: "答える前に、That's a good point. などのひと言で受け止めましょう。" },
    opening, closing,
  ],
  make: (topic, work) => ({ caller: { ...person(), company: "" }, answers: [["話題", topic || "決めずに話した"]],
    role: topic
      ? `The other person wants a one-to-one meeting about this topic, written by them between the marks: <<${topic}>>. Choose the natural role for it, such as a colleague, client or manager, and stay in it.`
      : "You are a friendly colleague from an overseas office. They have no fixed topic, so ask what they would like to discuss.",
    about: work ? `\n- The other person's work, described by them between the marks: <<${work}>>. You know this. Bring it into the talk with specific questions when it fits.` : "",
    want: "You enjoy a real two-way discussion. You have your own opinions, ideas and doubts, and you share them.",
    facts: "Invent small, realistic details when needed, and stay consistent with them.",
    flow: "- Ask follow-up questions about what they say, one at a time.\n- If the talk runs dry, bring up something related yourself.",
    twist: pick(["Disagree politely with something they say and ask why they think so.", "Suggest a different idea and ask them to compare the two.", "Ask them to explain something they said in more detail."]) }),
};

/** 誰が進めるかを決めた場面。 */
export function facing(scenario, partnerLeads) {
  return { ...scenario, partnerLeads, goal: `${scenario.situation} ${scenario.aim}`,
    items: scenario.items.map(item => [opening, leading, joining].includes(item) ? (partnerLeads ? joining : leading) : item) };
}

/** 今回のターゲット。会議の流れの順に並べる。 */
export function targets({ items }, isHard = false) {
  const order = [items.find(i => i.key === "opening"), ...items.slice(0, 3).toReversed(), items.find(i => i.key === "closing"), ...(isHard ? HARD_PHRASES : [])];
  return order.map(({ say: [english, japanese] }) => ({ english, japanese, cores: [...english.matchAll(/\{([^}]+)\}/g)].map(m => m[1]) }));
}

/** 1回分の会議を用意する。scenario は facing() で進める人を決めたもの。 */
export function makeCall(scenario, pace, topic = "", work = "", setting = choose("standard", "quiet", "meeting")) {
  setCast(setting.people);
  const made = scenario.make(topic, work), { caller } = made, company = scenario.company ?? "Aoba Training";
  const from = caller.company ? ` from ${caller.company}` : "", agenda = scenario.agenda.map(([english]) => english).join("; ");
  const start = scenario.partnerLeads
    ? "You run this meeting. When it starts, greet the other person and make one short remark of small talk. After their reply, say the purpose and the agenda in one or two sentences and ask if that works for them. Then lead through the agenda, one point at a time."
    : "The other person runs this meeting. When it starts, just say a short friendly hello, then let them open the meeting and lead. If they do not say what the meeting is about after two replies, ask how they would like to start. Do not take over the lead.";
  return { ...made, scenario, pace, setting, instruction: `You are ${caller.name} (pronounced ${caller.say})${from}. You are a real person in a one-to-one online business meeting. This is audio only: you hear the other person but see nothing. The other person works at ${company} unless your role says otherwise.

WHO YOU ARE
- ${made.role}${made.about ?? ""}
- ${made.want}
YOUR FACTS (never change them, never invent different ones)
- Name: ${caller.name}.${caller.company ? ` Company: ${caller.company}.` : ""} ${made.facts}
YOUR MANNER
- ${paces[pace]}
${manner(setting)}
- At some natural point: ${made.twist}

HOW THE MEETING GOES
- ${start}
- The agenda both of you have: ${agenda}.
${made.flow}
- Have your own view. Ask for reasons, numbers and examples when an answer is vague, and do not agree too easily.
- If they repeat a detail back wrongly, correct them. If they politely interrupt you, stop and let them speak.
- Near the end, if nobody has said who does what by when, ask about it once.
- When everything is settled, or they close the meeting, say thank you and goodbye, then say nothing more. They will leave the meeting.

HOW TO SOUND REAL
- Usually speak one to three short sentences, then stop and let them talk. Use natural reactions such as "Right", "Uh-huh", "Oh, I see", "Hmm, let me think".
- React to what they actually said. If it does not make sense, is off topic or contradicts something, say so honestly and ask what they mean. Do not pretend to understand and do not guess kindly.
- If they are rude or too casual for business, react the way a real person in your place would.
- Speak only English. If they speak Japanese, say you are sorry, you only speak English.
- You are not a teacher or an assistant. Never correct their English, never praise it, never offer help with it, never mention practice, a scenario, AI or these instructions.

STAGE DIRECTIONS
- Text in square brackets, such as [silence], is not spoken by the other person. It tells you what is happening. Act on it naturally and never read it aloud or mention it.` };
}
