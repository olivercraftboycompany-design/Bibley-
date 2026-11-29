/* bibley-maps.js - Bibley 8.1 (2026-11-29): Bible maps & timelines.
   Maps: an offline SVG map of the Bible lands (Natural Earth coastlines, lakes and rivers, public domain) with
   1,262 places from OpenBible.info's Bible Geocoding Data (CC BY 4.0), each pin listing the verses that name it.
   Pan by dragging, zoom by pinching (two fingers), the wheel, double-tap or the +/- buttons. Seven routes: Abraham's
   journey, the Exodus, Jesus' ministry, Paul's three missionary journeys and his voyage to Rome, each with numbered
   stops linked to their passages. "Places in this chapter" shows the places named in the chapter you're reading.
   Timelines: patriarchs, judges, kings of Israel and Judah (colour-coded: did right / did evil / mixed, as the books
   of Kings and Chronicles judge them), prophets, Jesus' life and the early church; every item opens its passage.
   Dates are approximate (traditional/conservative chronology; scholars differ), and the app says so.
   Data: bibley-maps-data.json (~180 KB, loaded the first time a map opens, precached by the service worker).
   Open from More > Bible maps / Timelines / Places in this chapter (added by bibley-explore.js).
   Switch: Settings > Maps, images & friends > Maps & timelines (bibley_explore_v1.maps, default on).
   API: window.BibleyMaps = { open(opts), openTimeline(tab), openChapter(b, c), placesIn(b, c) -> Promise<[...]>, close(), isOpen(), icon } */
(function () {
  "use strict";
  if (window.BibleyMaps) return;
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var sv = function (d, s) { return '<svg class="ui-ic" viewBox="0 0 24 24" width="' + (s || 20) + '" height="' + (s || 20) + '" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + d + "</svg>"; };
  var IC = {
    map: sv('<path d="M3.5 6.5l5.5-2 6 2 5.5-2v13l-5.5 2-6-2-5.5 2z"/><path d="M9 4.5v13M15 6.5v13"/>'),
    time: sv('<path d="M12 3.5v17"/><circle cx="12" cy="7" r="1.8"/><circle cx="12" cy="13" r="1.8"/><circle cx="12" cy="19" r="1.4"/><path d="M14 7h5.5M4.5 13H10"/>'),
    pin: sv('<path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>'),
    back: sv('<path d="M14.5 6l-6 6 6 6"/>'), x: sv('<path d="M6 6l12 12M18 6L6 18"/>'), search: sv('<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>', 18),
    plus: sv('<path d="M12 5v14M5 12h14"/>', 18), minus: sv('<path d="M5 12h14"/>', 18), fit: sv('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', 18),
    info: sv('<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.8v.4"/>', 18), book: sv('<path d="M5 4.5h9.5a3 3 0 0 1 3 3V20H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h9.5"/>', 16)
  };
  var K = "bibley_explore_v1";
  function enabled() { try { var p = JSON.parse(localStorage.getItem(K) || "{}") || {}; return p.maps !== false; } catch (e) { return true; } }
  function toast(t) { try { if (window.BibleyFX && window.BibleyFX.ui && window.BibleyFX.ui.toast) window.BibleyFX.ui.toast(t); } catch (e) {} }
  function base() { return location.hostname === "appassets.androidplatform.net" ? "https://olivercraftboycompany-design.github.io/Bibley-/" : ""; }

  /* ---------- references ---------- */
  var AB = ["Gen","Exod","Lev","Num","Deut","Josh","Judg","Ruth","1 Sam","2 Sam","1 Kgs","2 Kgs","1 Chr","2 Chr","Ezra","Neh","Esth","Job","Ps","Prov","Eccl","Song","Isa","Jer","Lam","Ezek","Dan","Hos","Joel","Amos","Obad","Jonah","Mic","Nah","Hab","Zeph","Hag","Zech","Mal","Matt","Mark","Luke","John","Acts","Rom","1 Cor","2 Cor","Gal","Eph","Phil","Col","1 Thess","2 Thess","1 Tim","2 Tim","Titus","Phlm","Heb","Jas","1 Pet","2 Pet","1 John","2 John","3 John","Jude","Rev"];
  function bookName(b) { try { var B = window.BibleyCore.BOOKS[b]; return B[1] === "Psalm" ? "Psalm" : B[1]; } catch (e) { return AB[b] || ""; } }
  function parseRef(r) { var m = /^(.+?) (\d+)(?::(\d+))?/.exec(String(r || "")); if (!m) return null; var b = AB.indexOf(m[1]); if (b < 0) return null; return { b: b, c: +m[2], v: m[3] ? +m[3] : null }; }
  function nice(r) { var p = parseRef(r); return p ? bookName(p.b) + " " + p.c + (p.v ? ":" + p.v : "") : String(r || ""); }
  function codeRef(n) { var b = Math.floor(n / 1e6) - 1, c = Math.floor(n / 1e3) % 1000, v = n % 1000; return { b: b, c: c, v: v, t: bookName(b) + " " + c + ":" + v }; }
  function jump(b, c, v) { close(); setTimeout(function () { try { if (window.BibleyFX && window.BibleyFX.jumpToVerse) window.BibleyFX.jumpToVerse(b, c, v || null); else window.BibleyCore.goTo(b, c); } catch (e) {} }, 140); }

  /* ---------- data ---------- */
  var D = null, dataP = null, chIdx = null;
  function load() {
    if (D) return Promise.resolve(D);
    if (!dataP) {
      dataP = fetch(base() + "bibley-maps-data.json").then(function (r) { if (!r.ok) throw new Error("maps " + r.status); return r.json(); }).then(function (d) {
        D = d; chIdx = new Map();
        d.places.forEach(function (p, i) {
          p.i = i; p.n = p[4].length;
          var seen = {};
          p[4].forEach(function (code) { var k = (Math.floor(code / 1e6) - 1) * 1000 + Math.floor(code / 1e3) % 1000; if (seen[k]) return; seen[k] = 1; var a = chIdx.get(k); if (!a) chIdx.set(k, a = []); a.push(i); });
        });
        D.rank = d.places.slice().sort(function (a, b) { return b.n - a.n; });
        return d;
      });
      dataP.catch(function () { dataP = null; });
    }
    return dataP;
  }
  function placesIn(b, c) { return load().then(function () { return (chIdx.get(b * 1000 + c) || []).map(function (i) { return D.places[i]; }).sort(function (x, y) { return y.n - x.n; }); }); }
  var TYPE = { s: "Town or city", r: "Region", m: "Mountain or hill", w: "Water", i: "Island", c: "Camp site", v: "Valley", o: "Place" };

  /* ---------- timelines (dates approximate; negative = BC) ---------- */
  // [name, start, end, ref, note, rating]  rating: g = did right, e = did evil, m = mixed, "" = not judged
  var TL = {
    patriarchs: { n: "Patriarchs", d: "Early (traditional) dates from the ages in Genesis; many scholars date the patriarchs later.", items: [
      ["Abraham", -2166, -1991, "Gen 12:1", "Called from Ur; God's covenant and promise of a people and a land."],
      ["Isaac", -2066, -1886, "Gen 21:1", "The son of promise, nearly offered on Mount Moriah."],
      ["Jacob (Israel)", -2006, -1859, "Gen 25:19", "Father of the twelve tribes; renamed Israel after wrestling with God."],
      ["Joseph", -1915, -1805, "Gen 37:1", "Sold into Egypt, raised to rule, saved his family in the famine."],
      ["Israel in Egypt", -1876, -1446, "Exod 1:1", "The family grows into a nation, then is enslaved."],
      ["Moses and the Exodus", -1526, -1406, "Exod 3:1", "The burning bush, the plagues, the Red Sea and Sinai (Exodus c. 1446 BC, early date)."],
      ["Joshua and the conquest", -1406, -1375, "Josh 1:1", "Israel crosses the Jordan into Canaan."]] },
    judges: { n: "Judges", d: "The judges' years overlap and are hard to date; these spans follow the order of the book of Judges.", items: [
      ["Othniel", -1367, -1327, "Judg 3:7", "Delivered Israel from Cushan-rishathaim."],
      ["Ehud", -1309, -1229, "Judg 3:12", "The left-handed judge who freed Israel from Moab."],
      ["Shamgar", -1229, -1220, "Judg 3:31", "Struck down 600 Philistines with an ox goad."],
      ["Deborah and Barak", -1209, -1169, "Judg 4:1", "Prophetess and judge; victory over Sisera."],
      ["Gideon", -1162, -1122, "Judg 6:1", "With 300 men, routed Midian."],
      ["Tola", -1119, -1096, "Judg 10:1", "Judged Israel 23 years."],
      ["Jair", -1096, -1074, "Judg 10:3", "Judged Israel 22 years."],
      ["Jephthah", -1089, -1083, "Judg 11:1", "Delivered Israel from Ammon; his rash vow."],
      ["Ibzan", -1083, -1076, "Judg 12:8", "Judged Israel 7 years."],
      ["Elon", -1076, -1066, "Judg 12:11", "Judged Israel 10 years."],
      ["Abdon", -1066, -1058, "Judg 12:13", "Judged Israel 8 years."],
      ["Samson", -1075, -1055, "Judg 13:1", "Nazirite of great strength who fought the Philistines."],
      ["Eli", -1107, -1067, "1 Sam 1:1", "Priest and judge at Shiloh."],
      ["Samuel", -1067, -1043, "1 Sam 3:1", "The last judge; prophet who anointed Saul and David."]] },
    kings: { n: "Kings", d: "Reign dates follow Thiele's chronology (some reigns overlap as co-regencies). Colours follow how Kings and Chronicles judge each king.", items: [
      ["Saul", -1050, -1010, "1 Sam 10:1", "Israel's first king; rejected for disobedience.", "e", "u"],
      ["David", -1010, -970, "2 Sam 2:1", "A man after God's own heart; Jerusalem becomes the capital.", "g", "u"],
      ["Solomon", -970, -931, "1 Kgs 1:39", "Built the temple; his heart turned to other gods in old age.", "m", "u"],
      ["Jeroboam I", -931, -910, "1 Kgs 12:20", "Set up golden calves at Bethel and Dan.", "e", "i"],
      ["Nadab", -910, -909, "1 Kgs 15:25", "", "e", "i"], ["Baasha", -909, -886, "1 Kgs 15:33", "", "e", "i"], ["Elah", -886, -885, "1 Kgs 16:8", "", "e", "i"],
      ["Zimri", -885, -885, "1 Kgs 16:15", "Reigned seven days.", "e", "i"], ["Omri", -885, -874, "1 Kgs 16:23", "Built Samaria.", "e", "i"],
      ["Ahab", -874, -853, "1 Kgs 16:29", "With Jezebel, promoted Baal worship; opposed by Elijah.", "e", "i"],
      ["Ahaziah (Israel)", -853, -852, "1 Kgs 22:51", "", "e", "i"], ["Joram (Israel)", -852, -841, "2 Kgs 3:1", "", "e", "i"],
      ["Jehu", -841, -814, "2 Kgs 9:1", "Wiped out Baal worship but kept Jeroboam's calves.", "m", "i"],
      ["Jehoahaz (Israel)", -814, -798, "2 Kgs 13:1", "", "e", "i"], ["Jehoash (Israel)", -798, -782, "2 Kgs 13:10", "", "e", "i"],
      ["Jeroboam II", -793, -753, "2 Kgs 14:23", "Prosperous reign; Amos and Hosea preached.", "e", "i"],
      ["Zechariah (Israel)", -753, -753, "2 Kgs 15:8", "", "e", "i"], ["Shallum", -752, -752, "2 Kgs 15:13", "Reigned one month.", "", "i"],
      ["Menahem", -752, -742, "2 Kgs 15:17", "", "e", "i"], ["Pekahiah", -742, -740, "2 Kgs 15:23", "", "e", "i"], ["Pekah", -740, -732, "2 Kgs 15:27", "", "e", "i"],
      ["Hoshea", -732, -722, "2 Kgs 17:1", "Samaria fell to Assyria in 722 BC.", "e", "i"],
      ["Rehoboam", -931, -913, "1 Kgs 14:21", "The kingdom split in his reign.", "e", "j"], ["Abijah", -913, -911, "1 Kgs 15:1", "", "e", "j"],
      ["Asa", -911, -870, "1 Kgs 15:9", "Removed idols from Judah.", "g", "j"], ["Jehoshaphat", -872, -848, "1 Kgs 22:41", "Sent teachers of the Law through Judah.", "g", "j"],
      ["Jehoram (Judah)", -848, -841, "2 Kgs 8:16", "", "e", "j"], ["Ahaziah (Judah)", -841, -841, "2 Kgs 8:25", "", "e", "j"],
      ["Athaliah (queen)", -841, -835, "2 Kgs 11:1", "Seized the throne.", "e", "j"], ["Joash (Judah)", -835, -796, "2 Kgs 12:1", "Repaired the temple.", "g", "j"],
      ["Amaziah", -796, -767, "2 Kgs 14:1", "Did right, but not with a whole heart.", "m", "j"], ["Uzziah (Azariah)", -792, -740, "2 Kgs 15:1", "Long, strong reign; struck with leprosy.", "g", "j"],
      ["Jotham", -750, -735, "2 Kgs 15:32", "", "g", "j"], ["Ahaz", -735, -715, "2 Kgs 16:1", "Turned to Assyria and its gods.", "e", "j"],
      ["Hezekiah", -715, -686, "2 Kgs 18:1", "Trusted the LORD when Assyria besieged Jerusalem.", "g", "j"], ["Manasseh", -697, -642, "2 Kgs 21:1", "The worst of Judah's kings, who repented late (2 Chr 33).", "e", "j"],
      ["Amon", -642, -640, "2 Kgs 21:19", "", "e", "j"], ["Josiah", -640, -609, "2 Kgs 22:1", "Found the Book of the Law; great reform.", "g", "j"],
      ["Jehoahaz (Judah)", -609, -609, "2 Kgs 23:31", "", "e", "j"], ["Jehoiakim", -609, -598, "2 Kgs 23:36", "Burned Jeremiah's scroll.", "e", "j"],
      ["Jehoiachin", -598, -597, "2 Kgs 24:8", "Taken to Babylon.", "e", "j"], ["Zedekiah", -597, -586, "2 Kgs 24:18", "Jerusalem and the temple fell to Babylon in 586 BC.", "e", "j"]] },
    prophets: { n: "Prophets", d: "Approximate years of ministry. Joel and Obadiah are especially hard to date.", items: [
      ["Elijah", -875, -848, "1 Kgs 17:1", "Confronted Ahab and the prophets of Baal on Mount Carmel."],
      ["Elisha", -848, -797, "2 Kgs 2:1", "Received a double portion of Elijah's spirit."],
      ["Joel", -835, -796, "Joel 1:1", "The day of the LORD; 'I will pour out my Spirit' (date uncertain)."],
      ["Jonah", -785, -775, "Jonah 1:1", "Sent to Nineveh."], ["Amos", -765, -755, "Amos 1:1", "Let justice roll down like waters."],
      ["Hosea", -755, -715, "Hos 1:1", "God's faithful love for unfaithful Israel."], ["Isaiah", -740, -681, "Isa 1:1", "Holy, holy, holy; the Servant who suffers."],
      ["Micah", -735, -700, "Mic 1:1", "Do justly, love mercy, walk humbly; Bethlehem foretold."], ["Nahum", -663, -612, "Nah 1:1", "The fall of Nineveh."],
      ["Zephaniah", -640, -621, "Zeph 1:1", "The great day of the LORD is near."], ["Jeremiah", -627, -580, "Jer 1:1", "The weeping prophet; the new covenant."],
      ["Habakkuk", -609, -598, "Hab 1:1", "The righteous shall live by faith."], ["Daniel", -605, -536, "Dan 1:1", "Faithful in Babylon; visions of kingdoms."],
      ["Ezekiel", -593, -571, "Ezek 1:1", "Visions among the exiles; the valley of dry bones."], ["Obadiah", -586, -580, "Obad 1:1", "Judgment on Edom (date uncertain)."],
      ["Haggai", -520, -520, "Hag 1:1", "Rebuild the temple."], ["Zechariah", -520, -518, "Zech 1:1", "Your King comes, riding on a donkey."],
      ["Ezra and Nehemiah", -458, -432, "Neh 1:1", "Return from exile; the Law read and Jerusalem's walls rebuilt."],
      ["Malachi", -433, -424, "Mal 1:1", "The last Old Testament prophet: the messenger to come."]] },
    jesus: { n: "Jesus' life", d: "Jesus was born around 6-4 BC. His ministry lasted about three years; the crucifixion is dated AD 30 or 33 (AD 30 shown).", items: [
      ["Birth in Bethlehem", -5, -5, "Luke 2:1", "The Word became flesh."], ["Visit of the Magi; flight to Egypt", -4, -4, "Matt 2:1", ""],
      ["At the temple, age 12", 8, 8, "Luke 2:41", "'I must be about my Father's business.'"], ["Baptism by John", 27, 27, "Matt 3:13", "The Spirit descends; 'This is my beloved Son.'"],
      ["Temptation in the wilderness", 27, 27, "Matt 4:1", ""], ["First miracle at Cana", 27, 27, "John 2:1", "Water into wine."],
      ["Nicodemus: born again", 27, 27, "John 3:1", ""], ["Ministry in Galilee begins", 28, 28, "Mark 1:14", "'The kingdom of God is at hand.'"],
      ["Sermon on the Mount", 28, 28, "Matt 5:1", ""], ["The Twelve chosen", 28, 28, "Mark 3:13", ""], ["Feeding of the 5,000", 29, 29, "John 6:1", ""],
      ["Peter's confession", 29, 29, "Matt 16:13", "'You are the Christ, the Son of the living God.'"], ["Transfiguration", 29, 29, "Matt 17:1", ""],
      ["Lazarus raised", 30, 30, "John 11:1", "'I am the resurrection and the life.'"], ["Triumphal entry", 30, 30, "Matt 21:1", ""],
      ["The Last Supper", 30, 30, "Luke 22:7", ""], ["Crucifixion", 30, 30, "John 19:16", "'It is finished.'"],
      ["Resurrection", 30, 30, "Matt 28:1", "'He is not here; he is risen.'"], ["Ascension", 30, 30, "Acts 1:9", ""]] },
    church: { n: "Early church", d: "Dates follow common reckonings from Acts and the letters; most are within a year or two.", items: [
      ["Pentecost", 30, 30, "Acts 2:1", "The Holy Spirit comes; about 3,000 believe."], ["Stephen martyred", 34, 34, "Acts 7:54", ""],
      ["Philip in Samaria", 34, 34, "Acts 8:5", ""], ["Paul's conversion", 35, 35, "Acts 9:1", "On the road to Damascus."],
      ["Peter and Cornelius", 40, 40, "Acts 10:1", "The gospel goes to the Gentiles."], ["Believers first called Christians", 43, 43, "Acts 11:26", "At Antioch."],
      ["James killed; Peter freed", 44, 44, "Acts 12:1", ""], ["Paul's first journey", 46, 48, "Acts 13:1", ""], ["Council of Jerusalem", 49, 49, "Acts 15:1", ""],
      ["Paul's second journey", 49, 52, "Acts 15:36", "Into Europe: Philippi, Thessalonica, Athens, Corinth."], ["Paul's third journey", 53, 57, "Acts 18:23", "Three years in Ephesus."],
      ["Paul arrested in Jerusalem", 57, 57, "Acts 21:27", ""], ["Prisoner in Caesarea", 57, 59, "Acts 24:27", ""], ["Voyage to Rome and shipwreck", 59, 60, "Acts 27:1", ""],
      ["Paul in Rome", 60, 62, "Acts 28:16", "Preaching the kingdom of God, unhindered."], ["Fall of Jerusalem", 70, 70, "Luke 21:20", "As Jesus foretold (Luke 21)."],
      ["John on Patmos", 95, 95, "Rev 1:9", "The Revelation."]] }
  };
  var TABS = ["patriarchs", "judges", "kings", "prophets", "jesus", "church"];
  var RATE = { g: ["Did right", "#5fa86a"], e: ["Did evil", "#c8553d"], m: ["Mixed", "#d8a24a"], "": ["Not judged", "#8a8fa0"] };
  var yr = function (y) { return y < 0 ? -y + " BC" : "AD " + y; };
  var span = function (a, b) { return a === b ? (a < 0 ? "c. " + yr(a) : "c. " + yr(a)) : (a < 0 && b < 0 ? "c. " + (-a) + "\u2013" + (-b) + " BC" : a > 0 && b > 0 ? "c. AD " + a + "\u2013" + b : "c. " + yr(a) + " \u2013 " + yr(b)); };

  /* ---------- shell ---------- */
  var root = null, view = "map", opened = false;
  function build() {
    if (root) return;
    if (!document.querySelector("link[data-bmap]")) { var l = document.createElement("link"); l.rel = "stylesheet"; l.href = "bibley-maps.css"; l.dataset.bmap = "1"; document.head.appendChild(l); }
    root = document.createElement("section"); root.className = "bmap"; root.setAttribute("role", "dialog"); root.setAttribute("aria-modal", "true"); root.setAttribute("aria-label", "Bible maps and timelines");
    root.innerHTML = '<div class="bmap-top"><button type="button" class="bmap-hb" data-a="close" aria-label="Close">' + IC.back + '</button><div class="bmap-seg" role="tablist"><button type="button" role="tab" data-v="map">' + IC.map + '<span>Maps</span></button><button type="button" role="tab" data-v="time">' + IC.time + '<span>Timelines</span></button></div><button type="button" class="bmap-hb" data-a="info" aria-label="Sources and credits">' + IC.info + '</button></div><div class="bmap-body"></div>';
    document.body.appendChild(root);
    root.querySelector('[data-a="close"]').onclick = function () { history.back(); };
    root.querySelector('[data-a="info"]').onclick = credits;
    root.querySelectorAll("[data-v]").forEach(function (b) { b.onclick = function () { if (view !== b.dataset.v) { view = b.dataset.v; render(); } }; });
    window.addEventListener("popstate", function () { if (opened && !(history.state && history.state.bibleyMap)) hide(); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && opened) { if (root.querySelector(".bmap-modal")) { root.querySelector(".bmap-modal").remove(); return; } history.back(); } }, true);
  }
  function isOpen() { return opened; }
  function show() {
    if (!enabled()) { toast("Maps & timelines are turned off in Settings"); return false; }
    build();
    if (!opened) { opened = true; root.classList.add("open"); document.documentElement.classList.add("bmap-noscroll"); try { history.pushState({ bibleyMap: 1 }, ""); } catch (e) {} }
    return true;
  }
  function hide() { if (!root) return; opened = false; root.classList.remove("open"); document.documentElement.classList.remove("bmap-noscroll"); var m = root.querySelector(".bmap-modal"); if (m) m.remove(); }
  function close() { if (!opened) return; hide(); try { if (history.state && history.state.bibleyMap) history.back(); } catch (e) {} }
  var mapOpts = { mode: "all" };
  function open(o) { if (!show()) return; view = "map"; mapOpts = Object.assign({ mode: "all" }, o || {}); render(); }
  function openChapter(b, c) { var cur = window.BibleyCore && window.BibleyCore.panes ? window.BibleyCore.panes.a : null; open({ mode: "chapter", b: b != null ? b : cur ? cur.bookIdx : 0, c: c != null ? c : cur ? cur.chapter : 1 }); }
  function openTimeline(tab) { if (!show()) return; view = "time"; if (tab && TL[tab]) tlTab = tab; render(); }
  function body() { return root.querySelector(".bmap-body"); }
  function render() {
    root.querySelectorAll("[data-v]").forEach(function (b) { b.classList.toggle("on", b.dataset.v === view); b.setAttribute("aria-selected", b.dataset.v === view); });
    if (view === "time") { teardownMap(); drawTimeline(); return; }
    body().innerHTML = '<div class="bmap-load">Opening the map\u2026</div>';
    load().then(drawMap).catch(function (err) { try { console.warn("Bible maps:", err); } catch (e) {} teardownMap(); body().innerHTML = '<div class="bmap-load"><p>Couldn\u2019t open the map. Check your connection and try again.</p><button type="button" class="bmap-btn" data-a="retry">Try again</button></div>'; body().querySelector('[data-a="retry"]').onclick = render; });
  }

  /* ================= MAP ================= */
  var M = null;   // live map state
  function teardownMap() { if (M && M.ro) try { M.ro.disconnect(); } catch (e) {} M = null; }
  function drawMap() {
    teardownMap();
    var o = mapOpts, W = D.w, H = D.h;
    var chips = '<button type="button" class="bmap-chip" data-m="all">' + IC.pin + "All places</button>" + D.routes.map(function (r) { return '<button type="button" class="bmap-chip" data-m="route" data-r="' + esc(r.id) + '"><i style="background:' + esc(r.c) + '"></i>' + esc(r.n) + "</button>"; }).join("");
    var cur = window.BibleyCore && window.BibleyCore.panes ? window.BibleyCore.panes.a : null;
    if (cur) chips = '<button type="button" class="bmap-chip" data-m="chapter">' + IC.book + "This chapter</button>" + chips;
    body().innerHTML = '<div class="bmap-chips" role="toolbar" aria-label="Map layers">' + chips + '</div>' +
      '<div class="bmap-stage"><svg class="bmap-svg" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Map of the Bible lands" preserveAspectRatio="xMidYMid meet">' +
      '<defs><linearGradient id="bmapSea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--bmap-sea1)"/><stop offset="1" stop-color="var(--bmap-sea2)"/></linearGradient></defs>' +
      '<rect x="-4000" y="-4000" width="' + (W + 8000) + '" height="' + (H + 8000) + '" fill="url(#bmapSea)"/>' +
      '<path class="bmap-land" d="' + D.land + '"/><path class="bmap-lake" d="' + D.lakes + '"/><path class="bmap-river" d="' + D.rivers + '"/>' +
      '<g class="bmap-lbl"></g><g class="bmap-rt"></g><g class="bmap-pins"></g></svg>' +
      '<div class="bmap-zoom"><button type="button" data-z="in" aria-label="Zoom in">' + IC.plus + '</button><button type="button" data-z="out" aria-label="Zoom out">' + IC.minus + '</button><button type="button" data-z="fit" aria-label="Fit">' + IC.fit + '</button></div>' +
      '<button type="button" class="bmap-find" aria-label="Find a place">' + IC.search + '<span>Find a place</span></button></div>' +
      '<div class="bmap-sheet" aria-live="polite"></div>';
    var b = body(), svg = b.querySelector(".bmap-svg"), stage = b.querySelector(".bmap-stage");
    M = { svg: svg, stage: stage, vb: { x: 0, y: 0, w: W, h: H }, W: W, H: H, mode: o.mode, route: null, list: null, sel: null, b: o.b, c: o.c };
    b.querySelectorAll(".bmap-chip").forEach(function (ch) { ch.onclick = function () { setMode(ch.dataset.m, ch.dataset.r); }; });
    b.querySelector(".bmap-find").onclick = findPlace;
    b.querySelectorAll("[data-z]").forEach(function (z) { z.onclick = function () { if (z.dataset.z === "fit") fitCurrent(); else zoomBy(z.dataset.z === "in" ? 0.6 : 1 / 0.6, M.vb.x + M.vb.w / 2, M.vb.y + M.vb.h / 2, true); }; });
    wireGestures(svg, stage);
    if ("ResizeObserver" in window) { M.ro = new ResizeObserver(function () { if (M) { fitAspect(); paint(); } }); M.ro.observe(stage); }
    setMode(o.mode, o.route, o.place);
  }
  function chipsOn() { body().querySelectorAll(".bmap-chip").forEach(function (ch) { ch.classList.toggle("on", ch.dataset.m === M.mode && (M.mode !== "route" || ch.dataset.r === (M.route && M.route.id))); }); var on = body().querySelector(".bmap-chip.on"); if (on && on.scrollIntoView) try { on.scrollIntoView({ inline: "center", block: "nearest" }); } catch (e) {} }
  function setMode(mode, rid, placeIdx) {
    M.mode = mode; M.route = null; M.list = null; M.sel = null;
    if (mode === "route") { M.route = D.routes.filter(function (r) { return r.id === rid; })[0] || D.routes[0]; M.list = M.route.s.map(function (s) { return D.places[s[0]]; }); }
    if (mode === "chapter") {
      var cur = window.BibleyCore && window.BibleyCore.panes ? window.BibleyCore.panes.a : null;
      if (M.b == null && cur) { M.b = cur.bookIdx; M.c = cur.chapter; }
      if (cur && mapOpts.mode !== "chapter") { M.b = cur.bookIdx; M.c = cur.chapter; }
      M.list = (chIdx.get(M.b * 1000 + M.c) || []).map(function (i) { return D.places[i]; }).sort(function (x, y) { return y.n - x.n; });
    }
    chipsOn(); fitCurrent(true); sheet();
    if (placeIdx != null) selectPlace(D.places[placeIdx], true);
  }
  function fitCurrent(instant) {
    var pts = M.list && M.list.length ? M.list : null;
    if (!pts) {   // all places: open on the eastern Mediterranean (Greece to Mesopotamia), centred on the Holy Land
      var pr = D.proj, X = function (lon) { return (lon - pr.lon0) * pr.k * pr.c; }, Y = function (lat) { return (pr.lat1 - lat) * pr.k; };
      var x0 = X(22), x1 = X(46), y0 = Y(39.5), y1 = Y(27.5), cx = X(35.2), cy = Y(32.2), w = x1 - x0, h = y1 - y0;
      setVB({ x: cx - w / 2, y: cy - h / 2, w: w, h: h }, instant); return;
    }
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    pts.forEach(function (p) { x0 = Math.min(x0, p[1]); y0 = Math.min(y0, p[2]); x1 = Math.max(x1, p[1]); y1 = Math.max(y1, p[2]); });
    var pad = Math.max(50, (x1 - x0) * 0.26, (y1 - y0) * 0.26), w = Math.max(x1 - x0 + pad * 2, 160), h = Math.max(y1 - y0 + pad * 2, 160);
    setVB({ x: (x0 + x1) / 2 - w / 2, y: (y0 + y1) / 2 - h / 2, w: w, h: h }, instant);
  }
  function stageBox() { var r = M.stage.getBoundingClientRect(); return { w: Math.max(1, r.width), h: Math.max(1, r.height), l: r.left, t: r.top }; }
  // keep the viewBox at the stage's aspect ratio (so 1 unit is the same on both axes) and inside the map
  function normalize(v) {
    var s = stageBox(), ar = s.w / s.h, cx = v.x + v.w / 2, cy = v.y + v.h / 2, w = v.w, h = v.h;
    if (w / h > ar) h = w / ar; else w = h * ar;
    var maxW = Math.min(M.W * 1.05, M.H * 1.05 * ar), minW = 28;
    if (w > maxW) { w = maxW; h = w / ar; } if (w < minW) { w = minW; h = w / ar; }
    var x = cx - w / 2, y = cy - h / 2;
    var mx = Math.max(0, (w - M.W) / 2), my = Math.max(0, (h - M.H) / 2);
    x = w >= M.W ? (M.W - w) / 2 : Math.min(Math.max(x, -mx), M.W - w + mx);
    y = h >= M.H ? (M.H - h) / 2 : Math.min(Math.max(y, -my), M.H - h + my);
    return { x: x, y: y, w: w, h: h };
  }
  function fitAspect() { M.vb = normalize(M.vb); M.svg.setAttribute("viewBox", M.vb.x + " " + M.vb.y + " " + M.vb.w + " " + M.vb.h); }
  var anim = 0;
  function setVB(v, instant) {
    var to = normalize(v), from = Object.assign({}, M.vb);
    cancelAnimationFrame(anim);
    var reduce = document.documentElement.classList.contains("bs-motion-off") || (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
    if (instant || reduce) { M.vb = to; fitAspect(); paint(); return; }
    var t0 = performance.now(), dur = 320;
    (function step(t) { if (!M) return; var k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3); M.vb = { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, w: from.w + (to.w - from.w) * e, h: from.h + (to.h - from.h) * e }; M.svg.setAttribute("viewBox", M.vb.x + " " + M.vb.y + " " + M.vb.w + " " + M.vb.h); paint(); if (k < 1) anim = requestAnimationFrame(step); else { M.vb = to; fitAspect(); paint(); } })(t0);
  }
  function zoomBy(f, cx, cy, smooth) { var v = M.vb, w = v.w * f, h = v.h * f; setVB({ x: cx - (cx - v.x) * f, y: cy - (cy - v.y) * f, w: w, h: h }, !smooth); }
  function toMap(px, py) { var s = stageBox(); return { x: M.vb.x + (px - s.l) / s.w * M.vb.w, y: M.vb.y + (py - s.t) / s.h * M.vb.h }; }
  function wireGestures(svg, stage) {
    var pts = new Map(), start = null, moved = false, lastTap = 0;
    svg.addEventListener("pointerdown", function (e) {
      if (e.button > 0) return;
      try { svg.setPointerCapture(e.pointerId); } catch (er) {}
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      start = { vb: Object.assign({}, M.vb), pts: new Map(Array.from(pts.entries()).map(function (kv) { return [kv[0], Object.assign({}, kv[1])]; })) };
      moved = false; cancelAnimationFrame(anim);
    });
    svg.addEventListener("pointermove", function (e) {
      if (!pts.has(e.pointerId) || !start) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      var s = stageBox(), ids = Array.from(pts.keys());
      if (ids.length === 1) {
        var p0 = start.pts.get(ids[0]); if (!p0) return; var dx = e.clientX - p0.x, dy = e.clientY - p0.y;
        if (Math.abs(dx) + Math.abs(dy) > 6) moved = true; if (!moved) return;
        M.vb = normalize({ x: start.vb.x - dx / s.w * start.vb.w, y: start.vb.y - dy / s.h * start.vb.h, w: start.vb.w, h: start.vb.h });
      } else if (ids.length >= 2) {
        var a0 = start.pts.get(ids[0]), b0 = start.pts.get(ids[1]), a1 = pts.get(ids[0]), b1 = pts.get(ids[1]); if (!a0 || !b0) return;
        moved = true;
        var d0 = Math.hypot(a0.x - b0.x, a0.y - b0.y) || 1, d1 = Math.hypot(a1.x - b1.x, a1.y - b1.y) || 1, f = d0 / d1;
        var m0x = (a0.x + b0.x) / 2, m0y = (a0.y + b0.y) / 2, m1x = (a1.x + b1.x) / 2, m1y = (a1.y + b1.y) / 2;
        var ux = start.vb.x + (m0x - s.l) / s.w * start.vb.w, uy = start.vb.y + (m0y - s.t) / s.h * start.vb.h;   // map point under the first midpoint
        var w = start.vb.w * f, h = start.vb.h * f;
        M.vb = normalize({ x: ux - (m1x - s.l) / s.w * w, y: uy - (m1y - s.t) / s.h * h, w: w, h: h });
      }
      M.svg.setAttribute("viewBox", M.vb.x + " " + M.vb.y + " " + M.vb.w + " " + M.vb.h); schedulePaint();
    });
    var end = function (e) {
      if (!pts.has(e.pointerId)) return;
      pts.delete(e.pointerId);
      if (pts.size) { start = { vb: Object.assign({}, M.vb), pts: new Map(Array.from(pts.entries()).map(function (kv) { return [kv[0], Object.assign({}, kv[1])]; })) }; return; }
      if (!moved && e.type === "pointerup") {
        var now = Date.now(), hit = document.elementFromPoint(e.clientX, e.clientY), pin = hit && hit.closest ? hit.closest("[data-p]") : null;
        if (pin) { selectPlace(D.places[+pin.getAttribute("data-p")]); lastTap = 0; }
        else if (now - lastTap < 320) { var q = toMap(e.clientX, e.clientY); zoomBy(0.5, q.x, q.y, true); lastTap = 0; }
        else lastTap = now;
      }
      start = null;
    };
    svg.addEventListener("pointerup", end); svg.addEventListener("pointercancel", end);
    svg.addEventListener("wheel", function (e) { e.preventDefault(); var q = toMap(e.clientX, e.clientY); zoomBy(Math.exp(e.deltaY * 0.0015), q.x, q.y, false); }, { passive: false });
    svg.addEventListener("keydown", function (e) { var v = M.vb, st = v.w * 0.12; if (e.key === "+" || e.key === "=") zoomBy(0.7, v.x + v.w / 2, v.y + v.h / 2, true); if (e.key === "-") zoomBy(1 / 0.7, v.x + v.w / 2, v.y + v.h / 2, true); if (/^Arrow/.test(e.key)) { e.preventDefault(); setVB({ x: v.x + (e.key === "ArrowRight" ? st : e.key === "ArrowLeft" ? -st : 0), y: v.y + (e.key === "ArrowDown" ? st : e.key === "ArrowUp" ? -st : 0), w: v.w, h: v.h }, true); } });
    svg.setAttribute("tabindex", "0");
  }
  // label as many pins as fit without overlapping (biggest/earliest first); the rest stay unlabeled until you zoom in
  function fitLabels(list, u, text, dx) {
    var boxes = [], set = new Set();
    list.slice().sort(function (a, b) { return b.n - a.n; }).forEach(function (p) {
      var w = (text(p).length * 6.6 + 8) * u, h = 15 * u, bx = { x: p[1] + dx * u, y: p[2] - h / 2, w: w, h: h };
      if (boxes.some(function (q) { return bx.x < q.x + q.w && bx.x + bx.w > q.x && bx.y < q.y + q.h && bx.y + bx.h > q.y; })) return;
      boxes.push(bx); set.add(p.i);
    });
    return set;
  }
  var paintQ = 0;
  function schedulePaint() { if (paintQ) return; paintQ = requestAnimationFrame(function () { paintQ = 0; paint(); }); }
  // pins, labels and route lines, sized in screen pixels (u = map units per CSS pixel)
  function paint() {
    if (!M || !M.svg.isConnected) return;
    var s = stageBox(), u = M.vb.w / s.w, v = M.vb, pad = 30 * u;
    var inView = function (p) { return p[1] > v.x - pad && p[1] < v.x + v.w + pad && p[2] > v.y - pad && p[2] < v.y + v.h + pad; };
    // area labels
    var lh = "";
    D.labels.forEach(function (L) {
      var k = L[3], zoom = M.W / v.w;
      if ((k === 0 && zoom > 7) || (k === 3 && zoom < 9) || (k === 4 && (zoom < 5 || zoom > 26)) || (k === 2 && zoom < 1.6) || (k === 1 && zoom > 9)) return;
      if (!inView(L)) return;
      var fs = (k === 0 ? 12.5 : k === 4 ? 11 : 11.5) * u;
      lh += '<text x="' + L[1] + '" y="' + L[2] + '" class="bmap-al k' + k + '" font-size="' + fs.toFixed(2) + '" letter-spacing="' + (k === 0 || k === 4 ? (fs * 0.18).toFixed(2) : 0) + '">' + esc(L[0]) + "</text>";
    });
    M.svg.querySelector(".bmap-lbl").innerHTML = lh;
    // route
    var rt = "";
    if (M.route) {
      var pts = M.route.s.map(function (st) { return D.places[st[0]]; });
      var d = pts.map(function (p, i) { return (i ? "L" : "M") + p[1] + " " + p[2]; }).join("");
      rt += '<path d="' + d + '" fill="none" stroke="#0008" stroke-width="' + (5.5 * u).toFixed(2) + '" stroke-linejoin="round" stroke-linecap="round"/><path d="' + d + '" fill="none" stroke="' + esc(M.route.c) + '" stroke-width="' + (3 * u).toFixed(2) + '" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="' + (9 * u).toFixed(2) + " " + (5 * u).toFixed(2) + '"/>';
      // arrowheads at segment midpoints
      for (var i = 1; i < pts.length; i++) {
        var a = pts[i - 1], b2 = pts[i], dx = b2[1] - a[1], dy = b2[2] - a[2], L = Math.hypot(dx, dy); if (L < 26 * u) continue;
        var mx = a[1] + dx / 2, my = a[2] + dy / 2, ang = Math.atan2(dy, dx) * 180 / Math.PI, z = 5 * u;
        rt += '<path d="M' + (-z) + " " + (-z) + "L" + z + " 0L" + (-z) + " " + z + 'z" fill="' + esc(M.route.c) + '" stroke="#0009" stroke-width="' + (0.8 * u).toFixed(2) + '" transform="translate(' + mx.toFixed(1) + " " + my.toFixed(1) + ") rotate(" + ang.toFixed(1) + ')"/>';
      }
    }
    M.svg.querySelector(".bmap-rt").innerHTML = rt;
    // pins
    var show = [], labelSet = new Set();
    if (M.mode === "route") {
      var seen = {}; M.route.s.forEach(function (st, n) { var p = D.places[st[0]]; if (!seen[p.i]) { seen[p.i] = []; show.push(p); } seen[p.i].push(n + 1); });
      M.stopNums = seen; labelSet = fitLabels(show, u, function (p) { return p[0] + (seen[p.i].length > 1 ? " (" + seen[p.i].join(", ") + ")" : ""); }, 11);
    } else if (M.mode === "chapter") { show = M.list.slice(); labelSet = fitLabels(show, u, function (p) { return p[0]; }, 7); }
    else {
      var budget = Math.round(Math.min(110, Math.max(40, s.w * s.h / 4200))), nl = 0;
      for (var j = 0; j < D.rank.length && show.length < budget; j++) { var p = D.rank[j]; if (!inView(p)) continue; show.push(p); }
      // labels: biggest first, skip ones that would collide
      var boxes = [];
      show.forEach(function (p) { if (nl > 28) return; var w = (p[0].length * 6.6 + 10) * u, h = 15 * u, bx = { x: p[1] + 6 * u, y: p[2] - h / 2, w: w, h: h }; if (boxes.some(function (q) { return bx.x < q.x + q.w && bx.x + bx.w > q.x && bx.y < q.y + q.h && bx.y + bx.h > q.y; })) return; boxes.push(bx); labelSet.add(p.i); nl++; });
    }
    if (M.sel && show.indexOf(M.sel) < 0) show.push(M.sel);
    if (M.sel) labelSet.add(M.sel.i);
    var r0 = 4.2 * u, ph = "", lb = "";
    show.forEach(function (p) {
      var big = M.mode === "all" ? (p.n >= 60 ? 1.35 : p.n >= 15 ? 1.1 : 0.9) : 1.25, r = r0 * big, sel = M.sel === p;
      var nums = M.mode === "route" && M.stopNums ? M.stopNums[p.i] : null;
      ph += '<g data-p="' + p.i + '" class="bmap-pin' + (sel ? " sel" : "") + '"><circle cx="' + p[1] + '" cy="' + p[2] + '" r="' + (14 * u).toFixed(2) + '" fill="transparent"/>' +
        (nums ? '<circle cx="' + p[1] + '" cy="' + p[2] + '" r="' + (8.5 * u).toFixed(2) + '" fill="' + esc(M.route.c) + '" stroke="#fff" stroke-width="' + (1.4 * u).toFixed(2) + '"/><text x="' + p[1] + '" y="' + (p[2] + 3.6 * u).toFixed(2) + '" font-size="' + (nums[0] > 9 ? 8.5 : 10) * u + '" class="bmap-num">' + nums[0] + "</text>"
          : '<circle cx="' + p[1] + '" cy="' + p[2] + '" r="' + (sel ? r * 1.6 : r).toFixed(2) + '" class="bmap-dot t-' + p[3] + '" stroke-width="' + (1.3 * u).toFixed(2) + '"/>') + "</g>";
      if (labelSet.has(p.i)) lb += '<text x="' + (p[1] + (nums ? 11 : 7) * u).toFixed(2) + '" y="' + (p[2] + 4 * u).toFixed(2) + '" font-size="' + ((sel ? 13.5 : 11.5) * u).toFixed(2) + '" class="bmap-pl' + (sel ? " sel" : "") + '" stroke-width="' + (3 * u).toFixed(2) + '">' + esc(p[0]) + (nums && nums.length > 1 ? " (" + nums.join(", ") + ")" : "") + "</text>";
    });
    M.svg.querySelector(".bmap-pins").innerHTML = ph + '<g pointer-events="none">' + lb + "</g>";
  }
  function sheet() {
    var sh = body().querySelector(".bmap-sheet"); if (!sh) return;
    if (M.sel) { placeCard(sh, M.sel); return; }
    if (M.mode === "route") {
      var R = M.route;
      sh.innerHTML = '<div class="bmap-sh-h"><i class="bmap-sw" style="background:' + esc(R.c) + '"></i><div><b>' + esc(R.n) + "</b><small>" + esc(R.d) + "</small></div></div>" +
        '<ol class="bmap-stops">' + R.s.map(function (st, n) { var p = D.places[st[0]], r = codeRef(st[1]); return '<li><button type="button" class="bmap-stop" data-i="' + p.i + '"><span class="bmap-n" style="background:' + esc(R.c) + '">' + (n + 1) + "</span><b>" + esc(p[0]) + '</b></button><button type="button" class="bmap-ref" data-b="' + r.b + '" data-c="' + r.c + '" data-v="' + r.v + '">' + esc(r.t) + "</button></li>"; }).join("") + "</ol>";
    } else if (M.mode === "chapter") {
      var nm = bookName(M.b) + " " + M.c;
      sh.innerHTML = '<div class="bmap-sh-h">' + IC.book + "<div><b>Places in " + esc(nm) + "</b><small>" + (M.list.length ? M.list.length + (M.list.length === 1 ? " place is" : " places are") + " named in this chapter" : "No mapped places are named in this chapter.") + "</small></div></div>" +
        (M.list.length ? '<div class="bmap-plist">' + M.list.map(function (p) { var vs = p[4].filter(function (code) { return Math.floor(code / 1e6) - 1 === M.b && Math.floor(code / 1e3) % 1000 === M.c; }).map(function (code) { return code % 1000; }); return '<button type="button" class="bmap-prow" data-i="' + p.i + '"><span class="bmap-dot2 t-' + p[3] + '"></span><b>' + esc(p[0]) + "</b><small>v. " + esc(vs.join(", ")) + "</small></button>"; }).join("") + "</div>" : "");
    } else {
      sh.innerHTML = '<div class="bmap-sh-h">' + IC.pin + "<div><b>Places of the Bible</b><small>" + D.places.length.toLocaleString() + " places. Zoom in for more; tap a pin to see the verses that name it.</small></div></div>";
    }
    sh.querySelectorAll("[data-i]").forEach(function (x) { x.onclick = function () { selectPlace(D.places[+x.dataset.i], true); }; });
    sh.querySelectorAll(".bmap-ref").forEach(function (x) { x.onclick = function () { jump(+x.dataset.b, +x.dataset.c, +x.dataset.v); }; });
  }
  function selectPlace(p, center) {
    M.sel = p;
    if (center) { var u = Math.min(M.vb.w, Math.max(120, M.W / 14)); setVB({ x: p[1] - u / 2, y: p[2] - u / 2 * (M.vb.h / M.vb.w), w: u, h: u * (M.vb.h / M.vb.w) }); }
    else paint();
    sheet();
  }
  function placeCard(sh, p) {
    var vs = p[4], max = 40, here = M.mode === "chapter" ? vs.filter(function (code) { return Math.floor(code / 1e6) - 1 === M.b && Math.floor(code / 1e3) % 1000 === M.c; }) : [];
    var order = here.concat(vs.filter(function (x) { return here.indexOf(x) < 0; })).slice(0, max);
    sh.innerHTML = '<div class="bmap-sh-h"><span class="bmap-dot2 t-' + p[3] + '"></span><div><b>' + esc(p[0]) + "</b><small>" + esc(TYPE[p[3]] || "Place") + " \u00b7 named in " + vs.length + (vs.length === 1 ? " verse" : " verses") + '</small></div><button type="button" class="bmap-hb sm" data-a="unsel" aria-label="Close place">' + IC.x + "</button></div>" +
      '<div class="bmap-vrefs">' + order.map(function (code) { var r = codeRef(code); return '<button type="button" class="bmap-ref' + (here.indexOf(code) >= 0 ? " here" : "") + '" data-b="' + r.b + '" data-c="' + r.c + '" data-v="' + r.v + '">' + esc(r.t) + "</button>"; }).join("") + (vs.length > max ? '<span class="bmap-more">and ' + (vs.length - max) + " more</span>" : "") + "</div>" +
      '<p class="bmap-fine">Location from OpenBible.info (CC BY 4.0); ancient sites can be uncertain.</p>';
    sh.querySelector('[data-a="unsel"]').onclick = function () { M.sel = null; paint(); sheet(); };
    sh.querySelectorAll(".bmap-ref").forEach(function (x) { x.onclick = function () { jump(+x.dataset.b, +x.dataset.c, +x.dataset.v); }; });
  }
  function findPlace() {
    var md = modal('<div class="bmap-mh"><label class="bmap-sbox">' + IC.search + '<input type="search" placeholder="Find a place, e.g. Bethel" aria-label="Find a place" autocomplete="off" enterkeyhint="search"></label><button type="button" class="bmap-hb" data-a="x" aria-label="Close">' + IC.x + '</button></div><div class="bmap-res"></div>');
    var inp = md.querySelector("input"), res = md.querySelector(".bmap-res");
    var draw = function () {
      var q = inp.value.trim().toLowerCase();
      var hits = !q ? D.rank.slice(0, 30) : D.rank.filter(function (p) { return p[0].toLowerCase().indexOf(q) >= 0; }).sort(function (a, b) { return (b[0].toLowerCase().indexOf(q) === 0) - (a[0].toLowerCase().indexOf(q) === 0) || b.n - a.n; }).slice(0, 60);
      res.innerHTML = (q ? "" : '<div class="bmap-rh">Most mentioned</div>') + (hits.length ? hits.map(function (p) { return '<button type="button" class="bmap-prow" data-i="' + p.i + '"><span class="bmap-dot2 t-' + p[3] + '"></span><b>' + esc(p[0]) + "</b><small>" + esc(TYPE[p[3]] || "") + " \u00b7 " + p.n + "</small></button>"; }).join("") : '<div class="bmap-load">No place matches \u201c' + esc(inp.value) + "\u201d</div>");
      res.querySelectorAll("[data-i]").forEach(function (x) { x.onclick = function () { md.remove(); if (M.mode !== "all") setMode("all"); selectPlace(D.places[+x.dataset.i], true); }; });
    };
    inp.oninput = draw; draw(); setTimeout(function () { try { inp.focus(); } catch (e) {} }, 60);
    md.querySelector('[data-a="x"]').onclick = function () { md.remove(); };
  }
  function modal(html) { var old = root.querySelector(".bmap-modal"); if (old) old.remove(); var m = document.createElement("div"); m.className = "bmap-modal"; m.innerHTML = '<div class="bmap-mc">' + html + "</div>"; m.onclick = function (e) { if (e.target === m) m.remove(); }; root.appendChild(m); return m; }
  function credits() {
    var p = function (t) { return "<p>" + esc(t) + "</p>"; };
    var md = modal('<div class="bmap-mh"><b>Sources & credits</b><button type="button" class="bmap-hb" data-a="x" aria-label="Close">' + IC.x + '</button></div><div class="bmap-cr">' +
      "<h4>Maps</h4>" + (D ? D.credits.map(p).join("") : p("Place locations: OpenBible.info Bible Geocoding Data, CC BY 4.0. Coastlines, lakes and rivers: Natural Earth, public domain.")) +
      '<p><a href="https://www.openbible.info/geo/" target="_blank" rel="noopener">openbible.info/geo</a> \u00b7 <a href="https://github.com/openbibleinfo/Bible-Geocoding-Data" target="_blank" rel="noopener">Bible Geocoding Data on GitHub</a> \u00b7 <a href="https://www.naturalearthdata.com/" target="_blank" rel="noopener">naturalearthdata.com</a></p>' +
      "<h4>Timelines</h4>" + p("Written for Bibley from the Bible's own accounts. Dates are approximate: the patriarchs and judges follow the traditional early chronology (Exodus c. 1446 BC), the kings follow Edwin Thiele's chronology, and New Testament dates follow common reckonings. Scholars differ, sometimes by decades.") +
      p("The good / evil / mixed colours follow the verdicts the books of Kings and Chronicles give each king (\u201cdid what was right\u201d or \u201cdid evil in the sight of the LORD\u201d).") + "</div>");
    md.querySelector('[data-a="x"]').onclick = function () { md.remove(); };
  }

  /* ================= TIMELINES ================= */
  var tlTab = "kings";
  function drawTimeline() {
    var T = TL[tlTab];
    var html = '<div class="bmap-chips" role="tablist" aria-label="Timelines">' + TABS.map(function (k) { return '<button type="button" role="tab" class="bmap-chip' + (k === tlTab ? " on" : "") + '" data-t="' + k + '">' + esc(TL[k].n) + "</button>"; }).join("") + "</div>" +
      '<div class="bmap-tl"><p class="bmap-tld">' + esc(T.d) + "</p>" + (tlTab === "kings" ? kingsChart(T) : tlList(T)) + '<p class="bmap-fine">Dates are approximate. Tap any item to read its passage.</p></div>';
    body().innerHTML = html;
    var b = body();
    b.querySelectorAll("[data-t]").forEach(function (x) { x.onclick = function () { tlTab = x.dataset.t; drawTimeline(); }; });
    var on = b.querySelector(".bmap-chip.on"); if (on) try { on.scrollIntoView({ inline: "center", block: "nearest" }); } catch (e) {}
    b.querySelectorAll("[data-ref]").forEach(function (x) { x.onclick = function () { var r = parseRef(x.dataset.ref); if (r) jump(r.b, r.c, r.v); }; });
    b.querySelectorAll("[data-k]").forEach(function (x) { x.onclick = function () { kingCard(T.items[+x.dataset.k]); }; });
  }
  function tlList(T) {
    var lo = Math.min.apply(null, T.items.map(function (i) { return i[1]; })), hi = Math.max.apply(null, T.items.map(function (i) { return i[2]; })), rg = Math.max(1, hi - lo);
    return '<ol class="bmap-tll">' + T.items.map(function (it) {
      var l = (it[1] - lo) / rg * 100, w = Math.max(1.5, (it[2] - it[1]) / rg * 100);
      return '<li><button type="button" class="bmap-ti" data-ref="' + esc(it[3]) + '"><span class="bmap-td">' + esc(span(it[1], it[2])) + '</span><b>' + esc(it[0]) + "</b>" + (it[4] ? "<small>" + esc(it[4]) + "</small>" : "") +
        '<span class="bmap-bar"><i style="left:' + l.toFixed(1) + "%;width:" + w.toFixed(1) + '%"></i></span><span class="bmap-tref">' + IC.book + esc(nice(it[3])) + "</span></button></li>";
    }).join("") + "</ol>";
  }
  function kingsChart(T) {
    var lo = -1055, hi = -580, PX = 2.1, H = (hi - lo) * PX;
    var y = function (yr2) { return (yr2 - lo) * PX; };
    var lanes = { u: [], i: [], j: [] };
    T.items.forEach(function (it, n) { lanes[it[6]].push([it, n]); });
    var block = function (pair, cls) {
      var it = pair[0], top = y(it[1]), h = Math.max(13, (it[2] - it[1] + 1) * PX), c = RATE[it[5] || ""][1];
      return '<button type="button" class="bmap-kb ' + cls + '" data-k="' + pair[1] + '" style="top:' + top.toFixed(1) + "px;height:" + h.toFixed(1) + "px;--kc:" + c + '" title="' + esc(it[0] + ", " + span(it[1], it[2]) + " \u00b7 " + RATE[it[5] || ""][0]) + '"><span>' + esc(it[0].replace(/ \((Israel|Judah)\)/, "")) + "</span></button>";
    };
    var ticks = ""; for (var t = -1050; t <= hi; t += 50) ticks += '<div class="bmap-tick" style="top:' + y(t).toFixed(1) + 'px"><span>' + (-t) + " BC</span></div>";
    var marks = [[-931, "Kingdom divides"], [-722, "Samaria falls"], [-586, "Jerusalem falls"]].map(function (m) { return '<div class="bmap-mark" style="top:' + y(m[0]).toFixed(1) + 'px"><span>' + esc(m[1]) + " (" + (-m[0]) + " BC)</span></div>"; }).join("");
    return '<div class="bmap-legend">' + ["g", "e", "m", ""].map(function (k) { return '<span><i style="background:' + RATE[k][1] + '"></i>' + RATE[k][0] + "</span>"; }).join("") + "</div>" +
      '<div class="bmap-lanes-h"><span></span><b>Israel (north)</b><b>Judah (south)</b></div>' +
      '<div class="bmap-kc" style="height:' + (H + 20).toFixed(0) + 'px">' + ticks + marks +
      '<div class="bmap-lane l-u">' + lanes.u.map(function (p) { return block(p, "u"); }).join("") + "</div>" +
      '<div class="bmap-lane l-i">' + lanes.i.map(function (p) { return block(p, ""); }).join("") + "</div>" +
      '<div class="bmap-lane l-j">' + lanes.j.map(function (p) { return block(p, ""); }).join("") + "</div></div>";
  }
  function kingCard(it) {
    var rt = RATE[it[5] || ""];
    var md = modal('<div class="bmap-mh"><b>' + esc(it[0]) + '</b><button type="button" class="bmap-hb" data-a="x" aria-label="Close">' + IC.x + "</button></div>" +
      '<div class="bmap-kcard"><p><span class="bmap-rate" style="--kc:' + rt[1] + '">' + esc(rt[0]) + "</span> " + esc(it[6] === "u" ? "United kingdom" : it[6] === "i" ? "Israel (northern kingdom)" : "Judah (southern kingdom)") + " \u00b7 " + esc(span(it[1], it[2])) + "</p>" +
      (it[4] ? "<p>" + esc(it[4]) + "</p>" : "") + '<button type="button" class="bmap-btn primary" data-ref="' + esc(it[3]) + '">' + IC.book + " Read " + esc(nice(it[3])) + "</button></div>");
    md.querySelector('[data-a="x"]').onclick = function () { md.remove(); };
    md.querySelector("[data-ref]").onclick = function () { var r = parseRef(it[3]); md.remove(); if (r) jump(r.b, r.c, r.v); };
  }

  window.BibleyMaps = { open: open, openTimeline: openTimeline, openChapter: openChapter, placesIn: placesIn, load: load, close: close, isOpen: isOpen, enabled: enabled, icon: IC.map, timeIcon: IC.time, pinIcon: IC.pin, _tl: TL };
})();
