#!/usr/bin/env node
/* tools/route-test.js - Bibley 10.8: checks that Study Assistant questions reach the right Bibley 3.0 / 4.0 handler.
   Runs bibley-v3.js understand() (follow-ups, people, facts, then the rules + classifier router) on a fresh conversation in
   Node, with the real KJV and router data from this folder. Each case lists the handler(s) that are right for it.
   Handlers: ref (read verses), search (find verses on a topic), define (word / Strong's dictionary), original (Hebrew / Greek of
   a verse), explain (what a verse or passage means), ask (open Bible question -> language model with KJV verses), person,
   fact, chat, clarify, compare.
   Usage: node tools/route-test.js [-v]   (exit code 1 when any case fails) */
"use strict";
const SEL = { ref: "Romans 8:28", text: "And we know that all things work together for good to them that love God, to them who are the called according to his purpose.", chapterRef: "Romans 8" };
const OPEN = { chapterRef: "Romans 8" };   // a chapter open, no verse tapped
const CASES = [
  // explain a verse
  ["explain John 3:16", "explain"],
  ["what does John 3:16 mean", "explain"],
  ["What does John 3:16 mean?", "explain"],
  ["meaning of Romans 8:28", "explain"],
  ["help me understand Romans 12:2", "explain"],
  ["tell me about John 3:16", "explain"],
  ["what is Romans 8 about", "explain"],
  ["can you explain John 3:16 to me", "explain"],
  ["what is the meaning of Psalm 23:1", "explain"],
  ["what does this verse mean", "explain", SEL],
  ["explain this verse", "explain", SEL],
  ["what does this mean", "explain", SEL],
  ["can you explain this verse", "explain", SEL],
  ["what does this chapter mean", ["explain", "ask"], OPEN],
  // open Bible questions
  ["who wrote Romans", "ask"],
  ["who wrote the book of Romans", "ask"],
  ["who is the author of Hebrews", "ask"],
  ["why did Jesus weep", "ask"],
  ["what does the Bible say about anxiety", ["ask", "search"]],
  ["what does it mean to be born again", "ask"],
  ["what does it mean to fear God", "ask"],
  ["explain the parable of the prodigal son", "ask"],
  ["is it a sin to be angry", "ask"],
  ["how can I be saved", "ask"],
  // define a word
  ["define agape", "define"],
  ["what does agape mean", "define"],
  ["what is the meaning of agape", "define"],
  ["what does the word selah mean", "define"],
  ["what does grace mean", "define"],
  ["meaning of propitiation", "define"],
  ["what is the Hebrew word for peace", "define"],
  ["what is the Greek word for love", "define"],
  ["G26", "define"],
  ["H7965", "define"],
  // the original language of a verse / word in a verse
  ["what is the Greek of John 1:1", "original"],
  ["show me Romans 8:28 in Greek", "original"],
  ["Genesis 1:1 in Hebrew", "original"],
  ["what does love mean in 1 John 4:8", "original"],
  // find verses
  ["find verses about hope", "search"],
  ["verses about forgiveness", "search"],
  ["Bible verses about strength", "search"],
  ["give me a verse for anxiety", "search"],
  ["is there a verse about not worrying", "search"],
  ["where in the Bible does it say love is patient", "search"],
  ["which verse says God is love", "search"],
  ["find verses about hope in Romans", "search"],
  // more phrasings (Bibley 10.8)
  ["what's the meaning of John 3:16", "explain"],
  ["explain Romans 8", "explain"],
  ["break down John 3:16", "explain"],
  ["what is the context of John 3:16", "explain"],
  ["summarize Romans 8", "explain"],
  ["explain Romans 8:28 simply", "explain"],
  ["what does John 3:16 mean in simple words", "explain"],
  ["what does Romans 8:28 say", "ref"],
  ["what does it say in John 3:16", "ref"],
  ["what is the Greek here", "original", SEL],
  ["what does this word mean in Greek", "original", SEL],
  ["can you give me the Hebrew of Psalm 23:1", "original"],
  ["define faith in Hebrews 11:1", "original"],
  ["what does the Greek word logos mean", "define"],
  ["what does amen mean", "define"],
  ["what is a Pharisee", ["define", "ask"]],
  ["why does Paul say this", "ask", SEL],
  ["how should I pray", "ask"],
  ["what is the book of Ruth about", "ask"],
  ["I need a verse for when I'm sad", "search"],
  ["verse for comfort", "search"],
  ["verses about love in 1 John", "search"],
  ["who is Paul", "person"],
  // numbered books after another word, and the passage each lands on (4th item = the first verse it must pick)
  ["what does 1 John 4:8 say", "ref", null, "1 John 4:8"],
  ["show me 1 Corinthians 13:4", "ref", null, "1 Corinthians 13:4"],
  ["explain 2 Timothy 3:16 for me", "explain", null, "2 Timothy 3:16"],
  ["what does 1 Peter 5:7 mean", "explain", null, "1 Peter 5:7"],
  ["tell me about Psalm 23", "explain", null, "Psalms 23:1"],
  ["what does love mean in 1 John 4:8", "original", null, "1 John 4:8"],
  // must NOT turn into "explain a verse"
  ["tell me about Moses", "person"],
  ["tell me about grace", ["ask", "define"]],
  ["summarize the book of Romans", "ask"],
  ["what does it mean to me", "ask"],
  // read a reference
  ["John 3:16", "ref"],
  ["read Psalm 23", "ref"],
  ["Romans 8:28-30", "ref"],
  ["show me 1 Cor 13:4", "ref"],
  // people, facts, chat
  ["who was Moses", "person"],
  ["how many books are in the Bible", "fact"],
  ["hello", "chat"],
  ["thanks", "chat"]
];
(async function () {
  const verbose = process.argv.includes("-v");
  const env = await require("./b3-node-env")({ quiet: true });
  let pass = 0; const fails = [];
  for (const c of CASES) {
    const q = c[0], want = [].concat(c[1]), ctx = Object.assign({ history: [] }, c[2] || {});
    let got = "", why = "", u0 = null;
    try { const u = u0 = await env.V3.understand(q, ctx); got = u.r.intent; why = (u.r.resolvedBy || []).join(",") + (u.r.term ? " term=" + u.r.term : ""); }
    catch (e) { got = "ERROR"; why = String(e && e.message || e); }
    if (c[3]) { const fr = u0 && ((u0.r.refs && u0.r.refs[0]) || u0.r.ref); const rr = fr ? fr.ref : "none"; why += " ref=" + rr; if (rr !== c[3]) got = got + "@" + rr; }
    const ok = want.indexOf(got) >= 0; if (ok) pass++; else fails.push([q, want.join("|"), got, why]);
    if (verbose) console.log((ok ? "  ok  " : "  FAIL") + "  " + q.padEnd(48) + " -> " + got.padEnd(8) + " (" + why + ")" + (ok ? "" : "  want " + want.join("|")));
  }
  console.log("\nroute-test: " + pass + "/" + CASES.length + " passed (" + Math.round(pass / CASES.length * 100) + "%)");
  if (fails.length && !verbose) fails.forEach(f => console.log("  FAIL  " + f[0] + "  -> " + f[2] + " (" + f[3] + "), want " + f[1]));
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
