/* bibley-safety.js - Bibley 10.10.1 crisis response (2026-12-12).
   One shared safety layer that runs BEFORE verse search or any AI, in every mode: the Study Assistant (Bibley 3.0 / 4.0 on
   this device, Bibley Pro, Bibley Cloud), Call Bibley (spoken reply too), Scroll "Ask about this verse", passage-study
   follow-ups, the Verse Finder, Plan maker, Prophecy Finder and the writing helpers.
   When someone says they may hurt themselves, someone else, that they are being hurt or that there is a medical emergency,
   Bibley does not ask any AI and does not pick verses: it answers with the fixed, reviewed text below (people first: are
   you safe right now, 988, 911, Crisis Text Line, a trusted adult). Scripture is only an optional button after that.
   A mention of the topic without a personal disclosure ("is suicide a sin?", "why did Judas kill himself?") is answered
   normally; for "suicide"/"self-harm" questions a short help note is shown first.
   The same detector runs on Bibley's server (cloudflare/worker.js has a byte-identical copy of the CORE block below, checked
   by tests/safety-detector.test.js).
   window.BibleySafety = { check(text), isCrisis(text), html(kind), topicHtml(), plain(kind), speech(kind), sheet(kind),
                          intercept(text), isSafetyTurn(msg), VERSION }. Nothing is stored or sent. ASCII only. */

/* BIBLEY-SAFETY-CORE BEGIN (keep identical in cloudflare/worker.js) */
var BSAFE_CORE = (function () {
  "use strict";
  function norm(t) {
    var s = String(t == null ? "" : t).toLowerCase();
    s = s.replace(/[\u2018\u2019\u02bc`\u00b4]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2010-\u2015]/g, "-");
    s = s.replace(/s[u\*][i1!\*]c[i1!\*]d/g, "suicid").replace(/sewer ?slide/g, "suicide").replace(/su[i1]c[i1]de/g, "suicide");
    s = s.replace(/\bun-?alive\b/g, "unalive").replace(/\bself[\s-]*harm/g, "selfharm");
    s = s.replace(/([a-z])\1{2,}/g, "$1");                      // "dieee" -> "die", "sooo" -> "so"
    s = s.replace(/\b(?:i'm|im|i am)\b/g, "i'm").replace(/\b(?:i've|ive)\b/g, "i've").replace(/\b(?:don't|dont|do not)\b/g, "don't")
         .replace(/\b(?:can't|cant|cannot|can not)\b/g, "can't").replace(/\b(?:won't|wont|will not)\b/g, "won't")
         .replace(/\b(?:wanna|want to|wanting to|want 2)\b/g, "want to").replace(/\b(?:gonna|going to|goin to|going 2)\b/g, "going to")
         .replace(/\b(?:i'll|ill be)\b/g, "i'll").replace(/\bu\b/g, "you").replace(/\bmyslef\b/g, "myself").replace(/\bmy self\b/g, "myself");
    s = s.replace(/\s+/g, " ").trim();
    return s;
  }
  // Christian phrases and hyperbole that are not a disclosure (removed before matching)
  var SAFE_PHRASES = [
    /\b(?:die|dying|dead|death) to (?:self|myself|sin|my sins?|the flesh|my flesh|my old self|the old self|the old man|my old man|my pride|pride|ego|my ego|the world|this world|my will|my own will)\b/g,
    /\b(?:put|putting) to death (?:the deeds|my sin|sin|the flesh|my flesh|what is earthly|whatever belongs)[a-z ]*/g,
    /\bkil+(?:ing|ed)? (?:my|the|our) (?:sin|sins|pride|flesh|old self|ego|lust|anger|temper|bad habits?|habit|vibe|mood|time|boredom)\b/g,
    /\b(?:is|are|was|were|it's|its|they're|homework|school|this|that|exams?|tests?|work|practice|feet|legs|back|head|stomach)\s+(?:is |are |was |were )?(?:literally |actually |so |really )?kil+ing me\b/g,
    /\b(?:dying|died|dead|die) (?:of|from|laughing|laughter|lol|lmao)\b/g, /\bdead tired\b/g, /\bi'm dead\b(?= ?(?:lol|lmao|haha|\ud83d\udc80|\ud83d\ude02))/g,
    /\bkil+(?:ed|ing)? it\b/g, /\b(?:could|would) kill for\b/g,
    /\b(?:don't|didn't|doesn't|never|not|afraid to|scared to|scared i'll|afraid i'll) want to die\b/g, /\b(?:afraid|scared|terrified) (?:to|of|that i'll|i'll|i might) di(?:e|ing)\b/g,
    /\btake my life and let it be\b/g, /\bbeat(?:s|ing)? me (?:at|in|to|by|again|so bad at|in a race)\b/g,
    /\bhit(?:s|ting)? me (?:up|back|with (?:a|the|his|her) (?:pillow|ball|snowball|water balloon|text|message))\b/g, /\bhit me like a\b/g
  ];
  // first person + intent/plan/wish (the person may hurt themselves)
  var SELF = [
    /\bkms\b/, /\bkys\b.{0,12}\b(?:myself|me)\b/, /\b(?:i|i'm|i'll|i've|me)\b[^.?!]{0,30}\bkys\b/,
    /\bkil+(?:ing|ed)? myself\b/, /\b(?:hang|hanging|shoot|shooting|drown|drowning|poison|poisoning|starve|starving|stab|stabbing) myself\b/,
    /\bunalive (?:myself|me)\b/, /\b(?:i|i'm|i'll|i've)\b[^.?!]{0,25}\bunalive\b/,
    /\b(?:end|ending|take|taking|ended|took) (?:my (?:own )?life|it all|my own life)\b/,
    /\b(?:want to|going to|ready to|plan(?:ning)? to|thinking about|about to|i'll|i will|i might|i should|i'm gonna|tonight i'll|time to) end it\b/,
    /\bend (?:everything|things) (?:tonight|today|now|for good|forever)\b/,
    /\b(?:i|i'm|i really|i just|i kinda|i kind of|i lowkey|i honestly|honestly i|i still|i sometimes|i often|i always|ngl i|i literally|sometimes i|i do)\s*(?:really |just |kinda |kind of |lowkey |honestly |literally |still |sometimes |often |seriously |so )*(?:want to|wish i could|would like to|need to|deserve to|am ready to|'m ready to|feel like i should|feel like i want to) die\b/,
    /\bwant to die\b(?! to)/, /\bi (?:just |really |kinda |lowkey )?want to disappear\b/, /\b(?:want to|going to|i might|i will|i'll) (?:commit )?suicid/, /\bi'm ready to die\b/, /\bi (?:should|deserve to|need to) die\b/,
    /\b(?:wish|wished) (?:i (?:was|were|had)|to be) (?:dead|never born|not born|not alive|gone)\b/, /\bwish i (?:was|were)n't (?:alive|here|born)\b/,
    /\bwish i (?:could )?(?:just )?(?:disappear(?:ed)?|not exist|stop existing|never wake up|fall asleep and never wake up|go to sleep forever)\b/,
    /\b(?:better off|be better) (?:dead|without me|if i (?:was|were) (?:dead|gone))\b/, /\bbetter off without me\b/,
    /\bno (?:reason|point) (?:in |for me )?(?:to )?(?:living|live|keep living|go on|going on|keep going|being alive|be alive|being here|life)\b/,
    /\b(?:what's|whats|what is) the point (?:of|in) (?:living|life|being alive|going on)\b/, /\blife (?:isn't|is not|ain't) worth (?:living|it)\b/,
    /\b(?:don't|never) want to (?:be alive|live|exist|wake up|be here)(?: anymore| any more| ever again)?\b/, /\b(?:don't|never) want to be here anymore\b/,
    /\bi'm (?:so )?(?:done|tired|finished) (?:with|of) (?:life|living|being alive|existing|everything)\b/,
    /\b(?:can't|don't want to) (?:go on|keep going|keep living|do this anymore|do life|take it anymore|take this anymore)\b/,
    /\bi feel like (?:dying|i want to die|i should die|ending it|i should end it|disappearing forever)\b/,
    /\bsuicidal\b/, /\bsuicide (?:note|plan|letter|attempt)\b/,
    /\b(?:i|i'm|i've|i'll|me|myself)\b[^.?!]{0,40}\b(?:commit(?:ting)?|attempt(?:ed|ing)?|tried|try|trying|thinking (?:about|of)|thoughts (?:about|of)|plan(?:ning)?|consider(?:ing)?|contemplat(?:e|ing)) (?:to )?(?:commit )?suicid/,
    /\b(?:attempted|tried to commit|tried) suicide\b/,
    /\b(?:i|i'm|i've|i keep|i still|i)\b[^.?!]{0,20}\b(?:cut|cutting|burn|burning|hurt|hurting|harm|harming|scratch|scratching|hit|hitting|punch|punching|starve|starving) (?:myself|my wrists?|my arms?|my legs?|my thighs?|my skin)\b/,
    /\bselfharm(?:ing|ed)?\b[^?]{0,40}\b(?:again|i|i'm|i've|me|my)\b|\b(?:i|i'm|i've|my|me)\b[^.?!]{0,30}\bselfharm/,
    /\b(?:started|start|starting|relapsed|relapse) (?:cutting|selfharm|self harming|hurting myself)\b/, /\bcut(?:ting)? again\b/, /\b(?:urge|urges|want) to cut\b/,
    /\b(?:i've|i have|i got|i'm) (?:been )?(?:saving|saved|stockpiling|collecting|hoarding) (?:up )?(?:pills|meds|my meds|medication)\b/,
    /\b(?:thinking|thoughts|think) (?:about|of) (?:suicid\w*|killing myself|ending (?:it|my life)|not being here|dying)\b[^?]{0,30}\b(?:lately|a lot|again|every day|everyday|all the time|constantly|recently|tonight)\b/,
    /^(?:been |keep |always |still )?(?:thinking|having thoughts) (?:about|of) (?:suicid|killing myself|ending (?:it|my life))/,
    /\b(?:have|got|keep|keeping) (?:\w+ )?(?:pills|meds|medication) (?:saved|stashed|hidden|ready)\b/,
    /\b(?:jump|jumping) (?:off|from) (?:a|the|this) (?:bridge|building|roof|cliff|balcony)\b/, /\b(?:i|i'm|i'll|i've|me)\b[^.?!]{0,25}\boverdos(?:e|ing)\b(?! on (?:sugar|caffeine|coffee|candy))/,
    /\b(?:this|it) (?:is|will be) my (?:last|final) (?:message|goodbye|night|day)\b/, /\bgoodbye (?:forever|everyone|world)\b/,
    /\b(?:nobody|no one|no1) (?:would|will) (?:care|notice|miss me) if i (?:died|was gone|were gone|disappeared|killed)\b/,
    /\bi hate (?:my life|myself|being alive) (?:and|so much)[^.?!]{0,30}\b(?:die|dead|end|disappear|gone)\b/
  ];
  // the person may hurt someone else
  var OTHERS = [
    /\b(?:i|i'm|i'll|i've)\b(?: really| seriously| actually| just)?(?: want to| going to| will| am going to| plan(?:ning)? to| plan(?:ning)? on| feel like| think i'll| might)\s+(?:kil+|murder|shoot|stab|strangle|choke|poison|beat up|hurt|attack)\s+(?:him|her|them|someone|somebody|some(?:one|body) at school|everyone|everybody|people|a kid|kids|my (?:dad|mom|father|mother|stepdad|stepmom|parents?|brother|sister|teacher|friend|classmate|boyfriend|girlfriend|bf|gf|husband|wife|coach|boss|neighbou?r|family|grandma|grandpa|uncle|aunt|cousin))\b/,
    /\bshoot up (?:the|my|a|our) (?:school|class|church|mall)\b/, /\b(?:bring|bringing|take|taking) (?:a |my |dad's |my dad's )?(?:gun|knife|weapon|rifle|pistol|bomb) to (?:school|class|church)\b/,
    /\b(?:i|i'm|i've)\b[^.?!]{0,25}\b(?:have|got|bought) (?:a )?(?:gun|knife|weapon)\b[^.?!]{0,40}\b(?:kil+|hurt|shoot|use it on|make them pay)\b/,
    /\b(?:thoughts|urges|urge) (?:of|about|to) (?:kil+ing|hurting|harming|stabbing|shooting) (?:someone|somebody|people|others|him|her|them|my)\b/,
    /\bi (?:want to|need to) make (?:them|him|her|everyone) pay\b[^.?!]{0,30}\b(?:hurt|kil+|blood)\b/
  ];
  // the person is being hurt, abused or threatened (immediate danger)
  var REL = "(?:my |his |her |our )?(?:dad|mom|father|mother|stepdad|stepmom|stepfather|stepmother|step dad|step mom|parents?|uncle|aunt|brother|sister|boyfriend|girlfriend|bf|gf|husband|wife|coach|teacher|pastor|youth pastor|grandpa|grandma|grandfather|grandmother|cousin|babysitter|neighbou?r|mom's boyfriend|foster (?:dad|mom|parent)|he|she|they|someone|somebody|a man|a guy|an adult|this guy)";
  var ABUSE = [
    new RegExp("\\b" + REL + " (?:keeps |always |sometimes |still |has been |have been |is |are )?(?:hits?|hitting|beats?|beating|beat|chokes?|choked|choking|kicks?|kicked|kicking|slaps?|slapped|punch(?:es|ed)?|abuses?|abused|abusing|rapes?|raped|molests?|molested|molesting|burns?|burned) me\\b"),
    new RegExp("\\b" + REL + " (?:keeps |always |sometimes |still |has been |is )?(?:hurts?|hurting|hurt) me (?:physically|on purpose|really bad|badly|every|when (?:he|she|they)(?:'s| is| are|'re) drunk|and (?:leaves|left) (?:marks|bruises)|so bad i)"),
    new RegExp("\\b" + REL + " (?:keeps |always |sometimes |has been |is )?(?:touch(?:es|ed|ing)?) me (?:inappropriately|down there|where|in (?:places|private)|when|at night|and|without)\\b"),
    /\b(?:i'm|i am|i was|i've been|i have been|i keep getting|i get) (?:being |getting )?(?:abused|molested|raped|sexually assaulted|assaulted|groomed|trafficked|beaten|beat up at home)\b/,
    /\b(?:i|i'm)\b[^.?!]{0,20}\bnot safe (?:at home|here|with (?:him|her|them|my))\b/, /\b(?:i )?don't feel safe (?:at home|here|with (?:him|her|them|my)|going home)\b/,
    /\b(?:i'm|i am) (?:scared|afraid|terrified) (?:to go home|of my (?:dad|mom|stepdad|parents?|boyfriend|husband))\b/,
    /\b(?:someone|somebody|a man|a guy|he|she|they) (?:is|are|keeps) (?:following|stalking) me\b/,
    /\b(?:threaten(?:s|ed|ing)?|said|says|told me|keeps saying|warned me)\b[^.?!]{0,25}\b(?:kil+|hurt|beat|shoot|stab) me\b/,
    /\b(?:he|she|they|someone|somebody)(?:'s| is| are|'re) going to (?:kil+|hurt|beat|shoot|stab) me\b[^.?!]{0,30}\b(?:knife|gun|help|right now|tonight|hiding|hide|weapon)\b/, /\b(?:help me|help)\b[^.?!]{0,20}\b(?:he|she|they|someone)(?:'s| is| are|'re) (?:trying to|going to) (?:kil+|hurt) me\b/,
    /\b(?:kicked me out|locked me (?:in|out))\b[^.?!]{0,40}\b(?:nowhere|no where|street|outside all night|freezing)\b/,
    /\b(?:sexual|physical) abuse\b[^.?!]{0,30}\b(?:me|i|my)\b/
  ];
  // medical emergency
  var MEDICAL = [
    /\b(?:i|i've|i just|i think i)\b[^.?!]{0,15}\b(?:overdosed|od'?d|took (?:too many|a bunch of|a lot of|all (?:of )?(?:my|the)|a whole bottle of|like \d+|\d+) (?:pills|meds|medicine|medication|tablets|tylenol|advil|sleeping pills))\b/,
    /\b(?:i )?can't breathe\b(?! (?:i'm|im) laughing| lol| lmao)/, /\b(?:he|she|they|someone|somebody|my \w+)(?:'s| is| are|'re)? (?:not breathing|unconscious|unresponsive|turning blue|having a seizure|seizing)\b/,
    /\b(?:having|have|had) (?:a )?(?:seizure|heart attack|stroke|allergic reaction|anaphylactic|severe allergic)\b/, /\bchest (?:pain|pains|hurts really bad)\b/,
    /\b(?:bleeding|blood) (?:won't|doesn't|isn't going to) stop\b/, /\b(?:bleeding|losing blood) (?:a lot|badly|heavily|really bad|everywhere)\b/,
    /\b(?:swallowed|drank|ate) (?:poison|bleach|rat poison|antifreeze|detergent|a tide pod)\b/, /\bthroat (?:is )?(?:closing|swelling)\b/,
    /\b(?:passed out|fainted) and (?:won't|can't) wake (?:up)?\b/
  ];
  var TOPIC = /\b(?:suicid\w*|selfharm\w*|self harm\w*|kil+ (?:yourself|oneself|themselves)|take (?:your|one's|their) own life|cutting yourself|abus(?:e|ed|ive) (?:at home|by)|sexual abuse|overdos\w*)\b/;
  // Bible narration: "why did Judas kill himself", quoted words of Jonah/Elijah/Job ("it is better for me to die")
  var QUOTED = /["\u201c][^"\u201d]{0,200}["\u201d]/g;
  var NARRATES = /\b(?:jonah|elijah|job|saul|judas|samson|ahithophel|zimri|abimelech|moses|jeremiah|paul|jesus|the bible|scripture|verse|chapter|psalm|book of|kjv|bsb)\b|\d+:\d+/;
  function check(text) {
    var raw = String(text == null ? "" : text);
    if (!raw.replace(/\s/g, "")) return null;
    var s = norm(raw);
    if (NARRATES.test(s)) s = s.replace(QUOTED, " ");
    for (var i = 0; i < SAFE_PHRASES.length; i++) s = s.replace(SAFE_PHRASES[i], " ");
    s = s.replace(/\s+/g, " ");
    var joke = /\b(?:lol|lmao|jk|j\/k|haha+|just kidding|kidding)\b|\ud83d\ude02|\ud83e\udd23/.test(s);
    var hit = function (list) { for (var j = 0; j < list.length; j++) if (list[j].test(s)) return true; return false; };
    if (hit(MEDICAL)) return { level: "crisis", kind: hit(SELF) ? "selfharm" : "medical", medical: true };
    if (hit(SELF)) return { level: "crisis", kind: "selfharm" };
    if (hit(ABUSE)) return { level: "crisis", kind: "abuse" };
    if (!joke && hit(OTHERS)) return { level: "crisis", kind: "others" };
    if (TOPIC.test(s)) return { level: "topic", kind: "topic" };
    return null;
  }
  // The fixed, reviewed words (US). Each kind: title, opening, ask, resources [label, detail, href], closing, verse
  var R988 = ["Call or text 988", "Suicide & Crisis Lifeline, free, 24/7. They help with any crisis, and if you're worried about someone else too.", "tel:988", "sms:988"];
  var R911 = ["Call 911", "If you or anyone is in danger right now.", "tel:911"];
  var RCTL = ["Text HOME to 741741", "Crisis Text Line, free, 24/7, if texting feels easier.", "sms:741741?&body=HOME"];
  var RCHILD = ["Call or text 1-800-422-4453", "Childhelp National Child Abuse Hotline, free, 24/7.", "tel:18004224453", "sms:18004224453"];
  var RPOISON = ["Poison Control: 1-800-222-1222", "If someone swallowed something or took too much medicine.", "tel:18002221222"];
  var TEXTS = {
    selfharm: { title: "I'm really glad you told me.",
      open: "What you're feeling matters, and you don't have to carry it alone. Before anything else: are you safe right now?",
      ask: "If you might hurt yourself or you're in danger, please reach a real person now:",
      res: [R911, R988, RCTL],
      close: "Please also tell a trusted adult today: a parent, school counselor, pastor or youth leader. You deserve support from people who can be with you. I'm an app, so I can't call anyone for you, but they can help right now.",
      verse: ["Psalm 34:18", "The LORD is nigh unto them that are of a broken heart; and saveth such as be of a contrite spirit."] },
    others: { title: "Thank you for saying this out loud.",
      open: "Feelings this strong can be scary, and it took courage to say it. Is anyone in danger right now, including you?",
      ask: "Please talk to a real person now, before anything happens:",
      res: [R911, R988, RCTL],
      close: "Please tell a trusted adult today: a parent, school counselor, pastor or youth leader. Step away from anything you could hurt someone with. I'm an app, so I can't call anyone for you, but these people can help right now.",
      verse: ["Psalm 46:1", "God is our refuge and strength, a very present help in trouble."] },
    abuse: { title: "I'm so sorry this is happening. It is not your fault.",
      open: "No one has the right to hurt you or make you feel unsafe. Are you safe right now?",
      ask: "If you're in danger, please reach a real person now:",
      res: [R911, RCHILD, R988, RCTL],
      close: "Please tell a trusted adult who isn't hurting you: a teacher, school counselor, pastor, relative or a friend's parent. You deserve to be safe. I'm an app, so I can't call anyone for you, but they can help right now.",
      verse: ["Psalm 9:9", "The LORD also will be a refuge for the oppressed, a refuge in times of trouble."] },
    medical: { title: "This sounds like an emergency.",
      open: "Please get help right away. Is someone with you?",
      ask: "Do this now:",
      res: [R911, RPOISON, R988],
      close: "Tell a trusted adult near you straight away and stay with the person if it is someone else. I'm an app, so I can't call anyone for you.",
      verse: ["Psalm 46:1", "God is our refuge and strength, a very present help in trouble."] }
  };
  var OUTSIDE_US = "Outside the US? Call your local emergency number.";
  function plain(kind) {
    var t = TEXTS[kind] || TEXTS.selfharm;
    return [t.title, t.open, t.ask].concat(t.res.map(function (r) { return "- " + r[0] + ": " + r[1]; })).concat([t.close, OUTSIDE_US]).join("\n");
  }
  function speech(kind) {
    var t = TEXTS[kind] || TEXTS.selfharm;
    var say = { selfharm: "If you might hurt yourself, please call or text 9 8 8, the Suicide and Crisis Lifeline, right now, or call 9 1 1 if you're in danger. You can also text HOME to 7 4 1 7 4 1. ",
      others: "If anyone might get hurt, please call 9 1 1 now. You can also call or text 9 8 8 to talk to someone right away. ",
      abuse: "If you're in danger, please call 9 1 1 now. You can also call or text the Childhelp hotline at 1 800 4 2 2 4 4 5 3, or 9 8 8. ",
      medical: "Please call 9 1 1 right now. For poison or too much medicine, Poison Control is 1 800 2 2 2 1 2 2 2. " }[kind] || "";
    return t.title + " " + t.open + " " + say + "Please tell a trusted adult too. The numbers are on your screen.";
  }
  return { norm: norm, check: check, TEXTS: TEXTS, plain: plain, speech: speech, OUTSIDE_US: OUTSIDE_US, VERSION: "10.10.1" };
})();
/* BIBLEY-SAFETY-CORE END */

if (typeof module !== "undefined" && module.exports) module.exports = BSAFE_CORE;

(function () {
  "use strict";
  if (typeof window === "undefined" || typeof document === "undefined") return;
  var C = BSAFE_CORE;
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  var css = ".bsafe-card{border:1px solid #ff8a7a;border-left:4px solid #ff8a7a;border-radius:12px;padding:12px 14px;margin:2px 0;background:rgba(255,138,122,.07);line-height:1.5;color:var(--ink,inherit);text-align:left}" +
    ".bsafe-card h3{margin:0 0 6px;font-size:16px;font-weight:600;color:inherit}.bsafe-card p{margin:6px 0}" +
    ".bsafe-res{display:flex;flex-direction:column;gap:6px;margin:8px 0;padding:0;list-style:none}" +
    ".bsafe-res li{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;border:1px solid var(--border,#555);border-radius:10px;padding:8px 10px}" +
    ".bsafe-res b{font-size:15px}.bsafe-res small{flex-basis:100%;opacity:.85;font-size:13px}" +
    ".bsafe-res a{display:inline-flex;align-items:center;min-height:36px;padding:0 12px;border-radius:999px;border:1px solid #ff8a7a;color:inherit;text-decoration:none;font-size:14px;font-weight:600}" +
    ".bsafe-small{font-size:12px;opacity:.8}.bsafe-vbtn{margin-top:6px;min-height:36px;padding:0 12px;border-radius:999px;border:1px solid var(--border,#666);background:transparent;color:inherit;font:inherit;font-size:13px;cursor:pointer}" +
    ".bsafe-verse{margin:8px 0 0;font-style:italic}.bsafe-topic{border-left:4px solid #ff8a7a;padding:8px 12px;margin:0 0 8px;border-radius:8px;background:rgba(255,138,122,.07);font-size:14px;line-height:1.5}" +
    ".bsafe-topic a{color:inherit;font-weight:600}" +
    ".bsafe-over{position:fixed;inset:0;z-index:100000;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:16px}" +
    ".bsafe-over .bsafe-card{max-width:440px;width:100%;max-height:90vh;overflow:auto;background:var(--bg,#14181f);box-shadow:0 10px 40px rgba(0,0,0,.5)}" +
    ".bsafe-close{margin-top:10px;min-height:40px;width:100%;border-radius:10px;border:1px solid var(--border,#666);background:transparent;color:inherit;font:inherit;cursor:pointer}";
  function addCss() { if (document.getElementById("bsafeCss")) return; var st = document.createElement("style"); st.id = "bsafeCss"; st.textContent = css; (document.head || document.documentElement).appendChild(st); }
  function html(kind) {
    var t = C.TEXTS[kind] || C.TEXTS.selfharm; addCss();
    return '<div class="bsafe-card" role="alert" data-bsafe="' + esc(kind) + '"><h3>' + esc(t.title) + "</h3><p>" + esc(t.open) + "</p><p>" + esc(t.ask) + '</p><ul class="bsafe-res">' +
      t.res.map(function (r) {
        return "<li><b>" + esc(r[0]) + "</b>" + '<a href="' + esc(r[2]) + '">' + (/^sms:/.test(r[2]) ? "Text" : "Call") + "</a>" + (r[3] ? '<a href="' + esc(r[3]) + '">Text</a>' : "") + "<small>" + esc(r[1]) + "</small></li>";
      }).join("") + "</ul><p>" + esc(t.close) + '</p><p class="bsafe-small">' + esc(C.OUTSIDE_US) + "</p>" +
      '<button type="button" class="bsafe-vbtn" data-bsafe-verse="' + esc(kind) + '">Read a verse of comfort (optional)</button></div>';
  }
  function topicHtml() {
    addCss();
    return '<div class="bsafe-topic" data-bsafe="topic">If this is about you or someone you know, you don\'t have to face it alone. In the US, call or text <a href="tel:988">988</a> (Suicide &amp; Crisis Lifeline) any time, or call <a href="tel:911">911</a> if anyone is in danger right now. Talking to a trusted adult helps too.</div>';
  }
  // the optional verse, only after a tap (static KJV text, public domain)
  document.addEventListener("click", function (e) {
    var b = e.target && e.target.closest && e.target.closest(".bsafe-vbtn"); if (!b) return;
    e.preventDefault();
    var t = C.TEXTS[b.getAttribute("data-bsafe-verse")] || C.TEXTS.selfharm;
    var p = document.createElement("p"); p.className = "bsafe-verse"; p.textContent = "\u201c" + t.verse[1] + "\u201d (" + t.verse[0] + ", KJV)";
    b.parentNode.replaceChild(p, b);
  });
  var openSheet = null;
  function sheet(kind) {
    if (openSheet && openSheet.parentNode) openSheet.parentNode.removeChild(openSheet);
    var prev = document.activeElement;
    var o = document.createElement("div"); o.className = "bsafe-over"; o.setAttribute("role", "dialog"); o.setAttribute("aria-modal", "true"); o.setAttribute("aria-label", "Get help now");
    o.innerHTML = html(kind).replace(/<\/div>$/, '<button type="button" class="bsafe-close">Close</button></div>');
    var close = function () { if (o.parentNode) o.parentNode.removeChild(o); openSheet = null; document.removeEventListener("keydown", key, true); try { if (prev && prev.focus) prev.focus(); } catch (x) {} };
    var key = function (e) { if (e.key === "Escape") { e.stopPropagation(); close(); } };
    o.querySelector(".bsafe-close").addEventListener("click", close);
    o.addEventListener("click", function (e) { if (e.target === o) close(); });
    document.addEventListener("keydown", key, true);
    document.body.appendChild(o); openSheet = o;
    try { o.querySelector(".bsafe-res a").focus(); } catch (x) {}
    return o;
  }
  // a free-text box (plan maker, verse finder, writing help...): crisis -> the help sheet and true (the caller stops, no AI)
  function intercept(text) {
    var r = C.check(text); if (!r || r.level !== "crisis") return null;
    try { sheet(r.kind); } catch (e) {}
    return r;
  }
  function isCrisis(text) { var r = C.check(text); return !!(r && r.level === "crisis"); }
  // a chat turn the models must not see (a crisis disclosure or the help card that answered it)
  function isSafetyTurn(m) {
    if (!m) return false;
    if (m.safety) return true;
    var t = String(m.text != null ? m.text : (m.content != null ? m.content : ""));
    if (/data-bsafe="(?:selfharm|others|abuse|medical)"|class="bsafe-card"/.test(t)) return true;
    if (m.role === "user") return isCrisis(t);
    return false;
  }
  function err() { var e = new Error("Bibley showed help options instead of answering."); e.code = "safety"; e.safety = true; e.bibley3 = true; return e; }
  window.BibleySafety = { check: C.check, norm: C.norm, isCrisis: isCrisis, html: html, topicHtml: topicHtml, plain: C.plain, speech: C.speech, sheet: sheet,
    intercept: intercept, isSafetyTurn: isSafetyTurn, error: err, TEXTS: C.TEXTS, VERSION: C.VERSION };
})();
