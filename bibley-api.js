(() => {
  "use strict";
  if (window.BibleyAPI) return;
  const BASE = "https://bibley-api.bibley.workers.dev";
  const OLD_BASE = "https://bibley.sites.tab.bot";
  const SOCIAL_BASE = "https://uofemjzghwmyaewsonbl.supabase.co/functions/v1/bibley";
  const PUSH_BASE = "https://bibley-push.sites.tab.bot";
  const enc = encodeURIComponent;

  function send(def, c, method, path, body) {
    c = c || {};
    const headers = { "Content-Type": "application/json" };
    if (c.token) headers.Authorization = "Bearer " + c.token;
    const init = { method, headers, body: body ? JSON.stringify(body) : undefined };
    if (c.keepalive != null) init.keepalive = c.keepalive;
    if (c.cache !== false) init.cache = "no-store";
    if (c.signal) init.signal = c.signal;
    return fetch((c.base != null ? c.base : def) + path, init);
  }
  const api = (c, method, path, body) => send(BASE, c, method, path, body);
  const social = (c, method, path, body) => send(SOCIAL_BASE, c, method, path, body);
  const push = (c, method, path, body) => send(PUSH_BASE, Object.assign({ cache: false }, c), method, path, body);

  const register = (c, body) => api(c, "POST", "/api/auth/register", body);
  const login = (c, body) => api(c, "POST", "/api/auth/login", body);
  const logout = c => api(c, "POST", "/api/auth/logout");
  const me = c => api(c, "GET", "/api/auth/me");
  const changePassword = (c, body) => api(c, "POST", "/api/auth/password", body);
  const deleteAccount = (c, body) => api(c, "DELETE", "/api/auth/account", body);
  const scopedToken = (c, body) => api(c, "POST", "/api/auth/scoped", body);

  const syncPull = c => api(c, "GET", "/api/sync");
  const syncPush = (c, items) => api(c, "POST", "/api/sync", { items });
  const backup = c => api(c, "GET", "/api/backup");

  const getWritings = (c, query) => api(c, "GET", "/api/writings?" + query);
  const getWriting = (c, id) => api(c, "GET", "/api/writings/" + enc(id));
  const createWriting = (c, body) => api(c, "POST", "/api/writings", body);
  const saveWriting = (c, id, body) => api(c, "PATCH", "/api/writings/" + enc(id), body);
  const deleteWriting = (c, id) => api(c, "DELETE", "/api/writings/" + enc(id));
  const addWritingComment = (c, id, body) => api(c, "POST", "/api/writings/" + enc(id) + "/comments", body);
  const deleteWritingComment = (c, id, commentId) => api(c, "DELETE", "/api/writings/" + enc(id) + "/comments/" + enc(commentId));
  const addWritingEditor = (c, id, body) => api(c, "POST", "/api/writings/" + enc(id) + "/editors", body);
  const removeWritingEditor = (c, id, username) => api(c, "DELETE", "/api/writings/" + enc(id) + "/editors/" + enc(username));
  const lookupUser = (c, username) => api(c, "GET", "/api/users/lookup?username=" + enc(username));

  const aiQuota = c => api(c, "GET", "/api/ai/quota");
  const aiChat = (c, body) => api(c, "POST", "/api/ai/chat", body);
  const aiAskUnlimited = (c, body) => api(c, "POST", "/api/ai/unlimited", body);
  const adminStats = c => api(c, "GET", "/api/admin/stats");
  const adminRequests = c => api(c, "GET", "/api/admin/requests");
  const adminDecide = (c, username, body) => api(c, "POST", "/api/admin/requests/" + enc(username), body);

  const migrateAccount = (c, body) => api(c, "POST", "/api/migrate/account", body);
  const migrateWritings = (c, body) => api(c, "POST", "/api/migrate/writings", body);
  const migrateDone = (c, body) => api(c, "POST", "/api/migrate/done", body);
  const migrateAdopt = (c, body) => api(c, "POST", "/api/migrate/adopt", body);

  const socialMe = c => social(c, "GET", "/api/social/me");
  const setSocialSettings = (c, body) => social(c, "PUT", "/api/social/settings", body);
  const getFriends = c => social(c, "GET", "/api/social/friends");
  const sendFriendRequest = (c, body) => social(c, "POST", "/api/social/friends/requests", body);
  const acceptFriendRequest = (c, id) => social(c, "POST", "/api/social/friends/requests/" + id + "/accept");
  const declineFriendRequest = (c, id) => social(c, "POST", "/api/social/friends/requests/" + id + "/decline");
  const cancelFriendRequest = (c, id) => social(c, "DELETE", "/api/social/friends/requests/" + id);
  const removeFriend = (c, username) => social(c, "DELETE", "/api/social/friends/" + enc(username));
  const getFeed = (c, before) => social(c, "GET", "/api/social/feed?limit=30" + (before ? "&before=" + before : ""));
  const postEvent = (c, body) => social(c, "POST", "/api/social/events", body);
  const deleteEvent = (c, id) => social(c, "DELETE", "/api/social/events/" + enc(id));
  const getEncouragements = c => social(c, "GET", "/api/social/encourage");
  const encourage = (c, body) => social(c, "POST", "/api/social/encourage", body);
  const markEncouragementsRead = c => social(c, "POST", "/api/social/encourage/read");
  const deleteEncouragement = (c, id) => social(c, "DELETE", "/api/social/encourage/" + enc(id));
  const getGroups = c => social(c, "GET", "/api/social/groups");
  const createGroup = (c, body) => social(c, "POST", "/api/social/groups", body);
  const getGroup = (c, id, day) => social(c, "GET", "/api/social/groups/" + id + (day ? "?day=" + day : ""));
  const renameGroup = (c, id, body) => social(c, "PATCH", "/api/social/groups/" + id, body);
  const deleteGroup = (c, id) => social(c, "DELETE", "/api/social/groups/" + id);
  const joinGroup = (c, id) => social(c, "POST", "/api/social/groups/" + id + "/join");
  const declineGroup = (c, id) => social(c, "POST", "/api/social/groups/" + id + "/decline");
  const leaveGroup = (c, id) => social(c, "POST", "/api/social/groups/" + id + "/leave");
  const inviteToGroup = (c, id, body) => social(c, "POST", "/api/social/groups/" + id + "/invite", body);
  const removeGroupMember = (c, id, username) => social(c, "DELETE", "/api/social/groups/" + id + "/members/" + enc(username));
  const getGroupDay = (c, id, day) => social(c, "GET", "/api/social/groups/" + id + "/days/" + day);
  const setGroupDayDone = (c, id, day, body) => social(c, "PUT", "/api/social/groups/" + id + "/days/" + day + "/done", body);
  const addGroupComment = (c, id, day, body) => social(c, "POST", "/api/social/groups/" + id + "/days/" + day + "/comments", body);
  const deleteGroupComment = (c, id, commentId) => social(c, "DELETE", "/api/social/groups/" + id + "/comments/" + commentId);

  const getShares = (c, writingId) => social(c, "GET", "/api/shares?writing_id=" + enc(writingId));
  const createShare = (c, body) => social(c, "POST", "/api/shares", body);
  const refreshShare = (c, shareId) => social(c, "PUT", "/api/shares/" + enc(shareId) + "/refresh");
  const deleteShare = (c, shareId) => social(c, "DELETE", "/api/shares/" + enc(shareId));
  const getShare = (c, shareId) => social(c, "GET", "/api/public/" + enc(shareId));

  const pushSubscribe = (c, body) => push(c, "POST", "/subscribe", body);
  const pushUnsubscribe = (c, body) => push(c, "POST", "/unsubscribe", body);

  const FS_KEY = "bibley_fellowship_demo_v1";
  const fsClone = v => JSON.parse(JSON.stringify(v));
  const fsMin = 60000, fsHour = 3600000, fsDay = 86400000;
  function fsSeed() {
    const now = Date.now();
    const people = {
      "mara.ellis": { name: "Mara Ellis", status: "Reading through Isaiah", online: true },
      "j.okafor": { name: "Jonah Okafor", status: "Memorizing Psalm 119", online: true },
      "ruth.adeyemi": { name: "Ruth Adeyemi", status: "Gospel of John, slowly", online: false },
      "samuel.reyes": { name: "Samuel Reyes", status: "Romans with the men's group", online: false },
      "elena.voss": { name: "Elena Voss", status: "Genesis, week 3", online: true },
      "thomas.grant": { name: "Thomas Grant", status: "Proverbs, a chapter a day", online: false },
      "hannah.lowe": { name: "Hannah Lowe", status: "Studying the Sermon on the Mount", online: true },
      "david.chen": { name: "David Chen", status: "Hebrews and the covenants", online: false },
      "abigail.price": { name: "Abigail Price", status: "Lamentations", online: false },
      "peter.nakamura": { name: "Peter Nakamura", status: "Acts 1 to 12", online: true }
    };
    const m = (from, text, ago, verse) => ({ id: "m" + Math.random().toString(36).slice(2, 9), from, text, at: now - ago, verse: verse || null });
    return {
      v: 1,
      session: null,
      profile: { name: "Oliver Holder", username: "oliver", email: "", status: "Reading through Isaiah", showOnline: true, allowCommunityDM: true, callsFriendsOnly: true },
      people,
      friends: ["mara.ellis", "j.okafor", "ruth.adeyemi", "samuel.reyes", "elena.voss", "thomas.grant", "david.chen"],
      blocked: [],
      requests: [
        { id: "rq1", dir: "in", username: "hannah.lowe", at: now - 3 * fsHour },
        { id: "rq2", dir: "in", username: "peter.nakamura", at: now - fsDay },
        { id: "rq3", dir: "out", username: "abigail.price", at: now - 2 * fsDay }
      ],
      chats: [
        { id: "c1", kind: "direct", with: "mara.ellis", unread: 2, noteId: "n1", messages: [
          m("mara.ellis", "Are you still on Isaiah 40 this week?", 3 * fsHour),
          m("oliver", "Yes. Verse 31 keeps coming back to me.", 2.8 * fsHour),
          m("mara.ellis", "Same. I put it in our shared note so we can work through it on Thursday.", 40 * fsMin, { ref: "Isaiah 40:31", b: 22, c: 40, v: 31, text: "But those who wait for the LORD will renew their strength. They will mount up with wings like eagles. They will run, and not be weary. They will walk, and not faint." }),
          m("mara.ellis", "Call tonight around eight?", 12 * fsMin)
        ] },
        { id: "c2", kind: "group", name: "Wednesday Men's Study", topic: "Romans", members: ["oliver", "samuel.reyes", "j.okafor", "david.chen", "thomas.grant"], owner: "samuel.reyes", unread: 5, noteId: "n2", messages: [
          m("samuel.reyes", "We pick up at Romans 8 this Wednesday. Read the whole chapter twice if you can.", 26 * fsHour),
          m("david.chen", "Verse 28 always gets quoted alone. Worth reading 26 to 30 together.", 20 * fsHour, { ref: "Romans 8:28", b: 44, c: 8, v: 28, text: "We know that all things work together for good for those who love God, for those who are called according to his purpose." }),
          m("j.okafor", "I will bring coffee.", 5 * fsHour),
          m("thomas.grant", "Running ten minutes late, start without me.", 2 * fsHour),
          m("samuel.reyes", "Notes from last week are in the group note.", 50 * fsMin)
        ] },
        { id: "c3", kind: "direct", with: "ruth.adeyemi", unread: 0, noteId: null, messages: [
          m("ruth.adeyemi", "Thank you for praying for my mother. She is home now.", 2 * fsDay),
          m("oliver", "That is wonderful news. Still praying.", 2 * fsDay - 20 * fsMin)
        ] },
        { id: "c4", kind: "group", name: "Psalms Reading Circle", topic: "Psalms", members: ["oliver", "elena.voss", "mara.ellis", "ruth.adeyemi"], owner: "oliver", unread: 0, noteId: null, messages: [
          m("elena.voss", "Psalm 23 tomorrow, then Psalm 27.", 3 * fsDay),
          m("oliver", "Sounds good to me.", 3 * fsDay - fsHour)
        ] }
      ],
      communities: [
        { id: "k1", name: "Through the Bible in a Year", about: "A daily reading community working through all 66 books together.", members: 1284, joined: true, channels: [
          { id: "ch1", name: "announcements", topic: "Reading schedule and news", messages: [
            m("elena.voss", "Week 51 readings are posted. Revelation 15 to 22, then we celebrate.", 2 * fsDay)
          ] },
          { id: "ch2", name: "daily-reading", topic: "Today's passage", messages: [
            m("hannah.lowe", "Today: Revelation 21. A new heaven and a new earth.", 5 * fsHour, { ref: "Revelation 21:4", b: 65, c: 21, v: 4, text: "He will wipe away every tear from their eyes. Death will be no more; neither will there be mourning, nor crying, nor pain, any more. The first things have passed away." }),
            m("peter.nakamura", "The contrast with Genesis 3 is striking when you read them in the same year.", 3 * fsHour),
            m("j.okafor", "The tree of life shows up again in chapter 22.", 70 * fsMin)
          ] },
          { id: "ch3", name: "questions", topic: "Ask anything about the reading", messages: [
            m("abigail.price", "How do people read the thousand years in chapter 20?", 9 * fsHour),
            m("david.chen", "There are three main views. I can share a short summary in the notes.", 8 * fsHour)
          ] },
          { id: "ch4", name: "prayer-requests", topic: "Pray for one another", messages: [
            m("ruth.adeyemi", "Please pray for my mother's recovery.", 4 * fsDay)
          ] }
        ] },
        { id: "k2", name: "Greek New Testament Readers", about: "Slow reading of the Greek text, one paragraph at a time.", members: 342, joined: true, channels: [
          { id: "ch5", name: "general", topic: "Introductions and help", messages: [
            m("thomas.grant", "Started Mounce this month. Any tips for vocabulary?", 30 * fsHour)
          ] },
          { id: "ch6", name: "john-1", topic: "John 1:1-18", messages: [
            m("david.chen", "Note the imperfect tense in verse 1. The Word was already there.", 6 * fsHour, { ref: "John 1:1", b: 42, c: 1, v: 1, text: "In the beginning was the Word, and the Word was with God, and the Word was God." })
          ] }
        ] },
        { id: "k3", name: "Women in the Word", about: "Weekly study of women of the Bible, with discussion each Tuesday.", members: 618, joined: false, channels: [
          { id: "ch7", name: "welcome", topic: "Start here", messages: [m("hannah.lowe", "Welcome. This month we are studying Ruth.", 3 * fsDay)] },
          { id: "ch8", name: "ruth", topic: "The book of Ruth", messages: [m("abigail.price", "Ruth 1:16 is one of the great vows in Scripture.", 2 * fsDay)] }
        ] },
        { id: "k4", name: "Puritan Classics Book Club", about: "Reading Bunyan, Owen and Baxter alongside the Scriptures they cite.", members: 211, joined: false, channels: [
          { id: "ch9", name: "general", topic: "Book club chat", messages: [m("samuel.reyes", "Next up: The Pilgrim's Progress, part one.", 5 * fsDay)] }
        ] }
      ],
      notes: [
        { id: "n1", title: "Isaiah 40 with Mara", kind: "direct", members: ["oliver", "mara.ellis"], chatId: "c1", updated: now - 40 * fsMin, updatedBy: "mara.ellis",
          body: "Isaiah 40:31\n\nWaiting is not passive. The Hebrew carries the sense of binding together, of hope that holds on.\n\nQuestions for Thursday:\n1. What does renewed strength look like this week?\n2. Where are we running ahead of God?" },
        { id: "n2", title: "Romans 8 study notes", kind: "group", members: ["oliver", "samuel.reyes", "j.okafor", "david.chen", "thomas.grant"], chatId: "c2", updated: now - 50 * fsMin, updatedBy: "samuel.reyes",
          body: "Romans 8:1-17 Life in the Spirit\nRomans 8:18-30 Future glory\nRomans 8:31-39 Nothing can separate us\n\nKey phrase: no condemnation (v1) and no separation (v39). The chapter is bracketed by both." },
        { id: "n3", title: "Advent readings", kind: "group", members: ["oliver", "elena.voss", "hannah.lowe"], chatId: null, updated: now - 3 * fsDay, updatedBy: "oliver",
          body: "Isaiah 9:2-7\nMicah 5:2-5\nLuke 1:26-38\nLuke 2:1-20\nJohn 1:1-14" }
      ],
      calls: []
    };
  }
  let fsState = null;
  function fsLoad() {
    if (fsState) return fsState;
    try { const s = JSON.parse(localStorage.getItem(FS_KEY) || "null"); if (s && s.v === 1) fsState = s; } catch (e) {}
    if (!fsState) { fsState = fsSeed(); fsSave(); }
    return fsState;
  }
  function fsSave() { try { localStorage.setItem(FS_KEY, JSON.stringify(fsState)); } catch (e) {} }
  const fsWait = (v, ms) => new Promise(r => setTimeout(() => r(fsClone(v)), ms == null ? 80 : ms));
  const fsFail = msg => new Promise((r, j) => setTimeout(() => j(new Error(msg)), 80));
  const fsMe = () => fsLoad().profile.username;
  const fsUser = u => { const s = fsLoad(); if (u === fsMe()) return { username: u, name: s.profile.name, status: s.profile.status, online: true }; const p = s.people[u]; return p ? { username: u, name: p.name, status: p.status, online: p.online } : { username: u, name: u, status: "", online: false }; };
  const fsChat = id => fsLoad().chats.find(c => c.id === id);
  const fsSummary = c => {
    const last = c.messages[c.messages.length - 1] || null;
    const o = { id: c.id, kind: c.kind, unread: c.unread || 0, noteId: c.noteId || null, last: last ? { from: fsUser(last.from), text: last.verse && !last.text ? last.verse.ref : last.text, at: last.at } : null };
    if (c.kind === "direct") { const u = fsUser(c.with); o.title = u.name; o.username = u.username; o.online = u.online; }
    else { o.title = c.name; o.topic = c.topic || ""; o.memberCount = c.members.length; o.owner = c.owner; }
    return o;
  };
  const fsMsg = m => Object.assign({}, m, { sender: fsUser(m.from) });
  const fsNoteOut = n => Object.assign({}, n, { collaborators: n.members.map(fsUser), updatedByUser: fsUser(n.updatedBy) });

  const fellowship = {
    demo: true,
    reset: () => { fsState = fsSeed(); fsSave(); return fsWait(true); },
    session: () => { const s = fsLoad(); return fsWait(s.session ? { signedIn: true, user: fsUser(fsMe()) } : { signedIn: false }); },
    login: body => {
      const s = fsLoad(), u = String(body && body.username || "").replace(/^@/, "").trim().toLowerCase();
      if (!u || !body.password) return fsFail("Enter your username and password.");
      s.session = { token: "demo-" + Date.now(), at: Date.now() };
      if (u !== s.profile.username && !s.people[u]) s.profile.username = u;
      fsSave(); return fsWait({ signedIn: true, user: fsUser(fsMe()) }, 300);
    },
    register: body => {
      const s = fsLoad(), b = body || {}, u = String(b.username || "").replace(/^@/, "").trim().toLowerCase();
      if (!b.name || !u || !b.email || !b.password) return fsFail("Fill in every field to create your account.");
      if (!/^[a-z0-9._]{3,24}$/.test(u)) return fsFail("Usernames use 3 to 24 letters, numbers, dots or underscores.");
      if (s.people[u]) return fsFail("That username is taken.");
      s.profile.name = String(b.name).trim(); s.profile.username = u; s.profile.email = String(b.email).trim();
      s.session = { token: "demo-" + Date.now(), at: Date.now() };
      fsSave(); return fsWait({ signedIn: true, user: fsUser(u) }, 300);
    },
    logout: () => { const s = fsLoad(); s.session = null; fsSave(); return fsWait({ signedIn: false }); },
    getProfile: () => fsWait(fsLoad().profile),
    saveProfile: patch => {
      const s = fsLoad(), p = patch || {};
      if (p.username != null) { const u = String(p.username).replace(/^@/, "").trim().toLowerCase(); if (!/^[a-z0-9._]{3,24}$/.test(u)) return fsFail("Usernames use 3 to 24 letters, numbers, dots or underscores."); p.username = u; }
      ["name", "username", "status", "showOnline", "allowCommunityDM", "callsFriendsOnly"].forEach(k => { if (p[k] != null) s.profile[k] = p[k]; });
      fsSave(); return fsWait(s.profile, 250);
    },

    getFriends: () => {
      const s = fsLoad();
      const friends = s.friends.map(fsUser).sort((a, b) => a.name.localeCompare(b.name));
      const requests = s.requests.map(r => Object.assign({}, r, { user: fsUser(r.username) }));
      return fsWait({ friends, requests });
    },
    searchUsers: q => {
      const s = fsLoad(), t = String(q || "").replace(/^@/, "").trim().toLowerCase();
      if (!t) return fsWait([]);
      const out = Object.keys(s.people).filter(u => u.includes(t) || s.people[u].name.toLowerCase().includes(t)).map(u => {
        const rq = s.requests.find(r => r.username === u);
        return Object.assign(fsUser(u), { relation: s.friends.includes(u) ? "friend" : s.blocked.includes(u) ? "blocked" : rq ? (rq.dir === "in" ? "incoming" : "outgoing") : "none" });
      });
      return fsWait(out.slice(0, 8), 200);
    },
    sendFriendRequest: username => {
      const s = fsLoad(), u = String(username || "").replace(/^@/, "");
      if (!s.people[u]) return fsFail("No one has that username.");
      if (!s.friends.includes(u) && !s.requests.some(r => r.username === u)) s.requests.push({ id: "rq" + Date.now(), dir: "out", username: u, at: Date.now() });
      fsSave(); return fsWait(true);
    },
    acceptFriendRequest: id => {
      const s = fsLoad(), r = s.requests.find(x => x.id === id);
      if (r) { s.requests = s.requests.filter(x => x.id !== id); if (!s.friends.includes(r.username)) s.friends.push(r.username); fsSave(); }
      return fsWait(true);
    },
    declineFriendRequest: id => { const s = fsLoad(); s.requests = s.requests.filter(x => x.id !== id); fsSave(); return fsWait(true); },
    cancelFriendRequest: id => { const s = fsLoad(); s.requests = s.requests.filter(x => x.id !== id); fsSave(); return fsWait(true); },
    removeFriend: username => { const s = fsLoad(); s.friends = s.friends.filter(u => u !== username); fsSave(); return fsWait(true); },
    blockUser: username => { const s = fsLoad(); s.friends = s.friends.filter(u => u !== username); s.requests = s.requests.filter(r => r.username !== username); if (!s.blocked.includes(username)) s.blocked.push(username); fsSave(); return fsWait(true); },

    getChats: () => {
      const s = fsLoad();
      const list = s.chats.filter(c => c.kind === "group" || !s.blocked.includes(c.with)).map(fsSummary).sort((a, b) => (b.last ? b.last.at : 0) - (a.last ? a.last.at : 0));
      return fsWait(list);
    },
    getChat: id => {
      const c = fsChat(id); if (!c) return fsFail("Conversation not found.");
      const o = fsSummary(c); o.messages = c.messages.map(fsMsg);
      if (c.kind === "group") o.members = c.members.map(u => Object.assign(fsUser(u), { role: u === c.owner ? "Host" : "Member" }));
      return fsWait(o);
    },
    markChatRead: id => { const c = fsChat(id); if (c) { c.unread = 0; fsSave(); } return fsWait(true, 0); },
    sendMessage: (chatId, body) => {
      const c = fsChat(chatId); if (!c) return fsFail("Conversation not found.");
      const msg = { id: "m" + Date.now(), from: fsMe(), text: String(body && body.text || ""), at: Date.now(), verse: body && body.verse || null };
      c.messages.push(msg); fsSave(); return fsWait(fsMsg(msg), 120);
    },
    openDirectChat: username => {
      const s = fsLoad(); let c = s.chats.find(x => x.kind === "direct" && x.with === username);
      if (!c) { c = { id: "c" + Date.now(), kind: "direct", with: username, unread: 0, noteId: null, messages: [] }; s.chats.unshift(c); fsSave(); }
      return fsWait({ id: c.id });
    },
    createGroupChat: body => {
      const s = fsLoad(), b = body || {};
      if (!String(b.name || "").trim()) return fsFail("Give the group a name.");
      if (!b.members || !b.members.length) return fsFail("Choose at least one friend.");
      const c = { id: "c" + Date.now(), kind: "group", name: String(b.name).trim(), topic: String(b.topic || "").trim(), members: [fsMe()].concat(b.members), owner: fsMe(), unread: 0, noteId: null, messages: [] };
      s.chats.unshift(c); fsSave(); return fsWait({ id: c.id }, 200);
    },
    addGroupMember: (chatId, username) => { const c = fsChat(chatId); if (c && c.kind === "group" && !c.members.includes(username)) { c.members.push(username); fsSave(); } return fsWait(true); },
    leaveGroup: chatId => { const s = fsLoad(); s.chats = s.chats.filter(c => c.id !== chatId); fsSave(); return fsWait(true); },

    getCommunities: () => {
      const s = fsLoad();
      return fsWait(s.communities.map(k => ({ id: k.id, name: k.name, about: k.about, members: k.members, joined: k.joined, channelCount: k.channels.length,
        last: (() => { let best = null; k.channels.forEach(ch => { const x = ch.messages[ch.messages.length - 1]; if (x && (!best || x.at > best.at)) best = { at: x.at, channel: ch.name }; }); return best; })() })));
    },
    getCommunity: id => {
      const k = fsLoad().communities.find(x => x.id === id); if (!k) return fsFail("Community not found.");
      return fsWait({ id: k.id, name: k.name, about: k.about, members: k.members, joined: k.joined, channels: k.channels.map(ch => ({ id: ch.id, name: ch.name, topic: ch.topic, count: ch.messages.length })) });
    },
    getChannel: (communityId, channelId) => {
      const k = fsLoad().communities.find(x => x.id === communityId), ch = k && k.channels.find(x => x.id === channelId);
      if (!ch) return fsFail("Channel not found.");
      return fsWait({ id: ch.id, name: ch.name, topic: ch.topic, community: k.name, messages: ch.messages.map(fsMsg) });
    },
    postToChannel: (communityId, channelId, body) => {
      const k = fsLoad().communities.find(x => x.id === communityId), ch = k && k.channels.find(x => x.id === channelId);
      if (!ch) return fsFail("Channel not found.");
      if (!k.joined) return fsFail("Join this community to post.");
      const msg = { id: "m" + Date.now(), from: fsMe(), text: String(body && body.text || ""), at: Date.now(), verse: body && body.verse || null };
      ch.messages.push(msg); fsSave(); return fsWait(fsMsg(msg), 120);
    },
    joinCommunity: id => { const k = fsLoad().communities.find(x => x.id === id); if (k && !k.joined) { k.joined = true; k.members++; fsSave(); } return fsWait(true, 200); },
    leaveCommunity: id => { const k = fsLoad().communities.find(x => x.id === id); if (k && k.joined) { k.joined = false; k.members--; fsSave(); } return fsWait(true, 200); },

    getNotes: () => fsWait(fsLoad().notes.slice().sort((a, b) => b.updated - a.updated).map(n => ({ id: n.id, title: n.title, kind: n.kind, chatId: n.chatId, updated: n.updated, updatedBy: fsUser(n.updatedBy), collaborators: n.members.map(fsUser), preview: n.body.split("\n").find(x => x.trim()) || "" }))),
    getNote: id => { const n = fsLoad().notes.find(x => x.id === id); return n ? fsWait(fsNoteOut(n)) : fsFail("Note not found."); },
    saveNote: (id, patch) => {
      const n = fsLoad().notes.find(x => x.id === id); if (!n) return fsFail("Note not found.");
      if (patch.title != null) n.title = String(patch.title); if (patch.body != null) n.body = String(patch.body);
      n.updated = Date.now(); n.updatedBy = fsMe(); fsSave(); return fsWait(fsNoteOut(n), 250);
    },
    createNote: body => {
      const s = fsLoad(), b = body || {}, members = [fsMe()].concat(b.members || []);
      const n = { id: "n" + Date.now(), title: String(b.title || "").trim() || "Untitled note", kind: members.length > 2 ? "group" : "direct", members, chatId: b.chatId || null, updated: Date.now(), updatedBy: fsMe(), body: String(b.body || "") };
      s.notes.unshift(n);
      if (b.chatId) { const c = fsChat(b.chatId); if (c) c.noteId = n.id; }
      fsSave(); return fsWait(fsNoteOut(n), 200);
    },
    noteForFriend: username => {
      const s = fsLoad(); let n = s.notes.find(x => x.kind === "direct" && x.members.includes(username));
      if (!n) {
        const chat = s.chats.find(c => c.kind === "direct" && c.with === username);
        n = { id: "n" + Date.now(), title: "Notes with " + fsUser(username).name, kind: "direct", members: [fsMe(), username], chatId: chat ? chat.id : null, updated: Date.now(), updatedBy: fsMe(), body: "" };
        s.notes.unshift(n); if (chat) chat.noteId = n.id; fsSave();
      }
      return fsWait({ id: n.id });
    },
    noteForChat: chatId => {
      const s = fsLoad(), c = fsChat(chatId); if (!c) return fsFail("Conversation not found.");
      if (c.noteId && s.notes.some(n => n.id === c.noteId)) return fsWait({ id: c.noteId });
      const members = c.kind === "group" ? c.members.slice() : [fsMe(), c.with];
      const n = { id: "n" + Date.now(), title: c.kind === "group" ? c.name + " notes" : "Notes with " + fsUser(c.with).name, kind: c.kind, members, chatId, updated: Date.now(), updatedBy: fsMe(), body: "" };
      s.notes.unshift(n); c.noteId = n.id; fsSave(); return fsWait({ id: n.id });
    },
    addNoteCollaborator: (id, username) => { const n = fsLoad().notes.find(x => x.id === id); if (n && !n.members.includes(username)) { n.members.push(username); if (n.members.length > 2) n.kind = "group"; fsSave(); } return n ? fsWait(fsNoteOut(n)) : fsFail("Note not found."); },
    removeNoteCollaborator: (id, username) => { const n = fsLoad().notes.find(x => x.id === id); if (n && username !== fsMe()) { n.members = n.members.filter(u => u !== username); fsSave(); } return n ? fsWait(fsNoteOut(n)) : fsFail("Note not found."); },
    deleteNote: id => { const s = fsLoad(); s.notes = s.notes.filter(n => n.id !== id); s.chats.forEach(c => { if (c.noteId === id) c.noteId = null; }); fsSave(); return fsWait(true); },

    shareTargets: () => {
      const s = fsLoad();
      return fsWait({
        friends: s.friends.map(fsUser).sort((a, b) => a.name.localeCompare(b.name)),
        groups: s.chats.filter(c => c.kind === "group").map(c => ({ id: c.id, name: c.name, memberCount: c.members.length })),
        channels: s.communities.filter(k => k.joined).flatMap(k => k.channels.map(ch => ({ id: k.id + ":" + ch.id, community: k.name, name: ch.name }))),
        notes: s.notes.map(n => ({ id: n.id, title: n.title, kind: n.kind }))
      });
    },
    shareVerse: (target, verse, text) => {
      const s = fsLoad(), t = target || {}, v = verse || {};
      const verseRec = { ref: v.ref, b: v.b, c: v.c, v: v.v, text: v.text, version: v.version || "" };
      const msg = { id: "m" + Date.now(), from: fsMe(), text: String(text || ""), at: Date.now(), verse: verseRec };
      if (t.type === "friend") { let c = s.chats.find(x => x.kind === "direct" && x.with === t.id); if (!c) { c = { id: "c" + Date.now(), kind: "direct", with: t.id, unread: 0, noteId: null, messages: [] }; s.chats.unshift(c); } c.messages.push(msg); fsSave(); return fsWait({ kind: "chat", id: c.id }, 200); }
      if (t.type === "group") { const c = fsChat(t.id); if (!c) return fsFail("Group not found."); c.messages.push(msg); fsSave(); return fsWait({ kind: "chat", id: c.id }, 200); }
      if (t.type === "channel") { const [kid, cid] = String(t.id).split(":"); const k = s.communities.find(x => x.id === kid), ch = k && k.channels.find(x => x.id === cid); if (!ch) return fsFail("Channel not found."); ch.messages.push(msg); fsSave(); return fsWait({ kind: "channel", id: kid, channel: cid }, 200); }
      if (t.type === "note") { const n = s.notes.find(x => x.id === t.id); if (!n) return fsFail("Note not found."); n.body = (n.body ? n.body.replace(/\s+$/, "") + "\n\n" : "") + v.ref + (v.version ? " (" + v.version + ")" : "") + "\n" + v.text + (text ? "\n" + text : ""); n.updated = Date.now(); n.updatedBy = fsMe(); fsSave(); return fsWait({ kind: "note", id: n.id }, 200); }
      return fsFail("Choose where to share.");
    },

    startCall: target => {
      const s = fsLoad(), t = target || {};
      let call;
      if (t.type === "group") { const c = fsChat(t.id); if (!c) return fsFail("Group not found."); call = { id: "call" + Date.now(), kind: "group", title: c.name, chatId: c.id, host: fsMe(), participants: c.members.slice(0, 4) }; }
      else { const u = fsUser(t.id); call = { id: "call" + Date.now(), kind: "direct", title: u.name, host: fsMe(), participants: [fsMe(), t.id] }; }
      call.state = "active"; call.startedAt = Date.now(); s.calls = [call]; fsSave();
      return fsWait(fsCallOut(call), 200);
    },
    simulateIncomingCall: kind => {
      const s = fsLoad();
      const call = kind === "group"
        ? { id: "call" + Date.now(), kind: "group", title: "Wednesday Men's Study", chatId: "c2", host: "samuel.reyes", caller: "samuel.reyes", participants: ["samuel.reyes", "j.okafor", "david.chen", fsMe()], state: "incoming" }
        : { id: "call" + Date.now(), kind: "direct", title: fsUser("mara.ellis").name, host: "mara.ellis", caller: "mara.ellis", participants: ["mara.ellis", fsMe()], state: "incoming" };
      s.calls = [call]; fsSave(); return fsWait(fsCallOut(call), 150);
    },
    acceptCall: id => { const s = fsLoad(), c = s.calls.find(x => x.id === id); if (!c) return fsFail("The call has ended."); c.state = "active"; c.startedAt = Date.now(); fsSave(); return fsWait(fsCallOut(c), 200); },
    declineCall: id => { const s = fsLoad(); s.calls = s.calls.filter(x => x.id !== id); fsSave(); return fsWait(true); },
    endCall: id => { const s = fsLoad(); s.calls = s.calls.filter(x => x.id !== id); fsSave(); return fsWait(true); },
    addToCall: (id, username) => { const s = fsLoad(), c = s.calls.find(x => x.id === id); if (c && !c.participants.includes(username)) { c.participants.push(username); fsSave(); } return c ? fsWait(fsCallOut(c)) : fsFail("The call has ended."); },
    setMuted: (id, muted) => fsWait({ id, muted: !!muted }, 40),
    setAudioOutput: (id, output) => fsWait({ id, output }, 40),
    syncPassage: (id, verse) => fsWait({ id, verse, at: Date.now() }, 120),
    activeCall: () => { const s = fsLoad(); return fsWait(s.calls[0] ? fsCallOut(s.calls[0]) : null, 0); }
  };
  function fsCallOut(c) {
    return Object.assign({}, c, { callerUser: c.caller ? fsUser(c.caller) : null,
      people: c.participants.map(u => Object.assign(fsUser(u), { role: u === c.host ? "Host" : "Member", muted: false })) });
  }

  window.BibleyAPI = {
    BASE, OLD_BASE, SOCIAL_BASE, PUSH_BASE, send,
    register, login, logout, me, changePassword, deleteAccount, scopedToken,
    syncPull, syncPush, backup,
    getWritings, getWriting, createWriting, saveWriting, deleteWriting, addWritingComment, deleteWritingComment, addWritingEditor, removeWritingEditor, lookupUser,
    aiQuota, aiChat, aiAskUnlimited, adminStats, adminRequests, adminDecide,
    migrateAccount, migrateWritings, migrateDone, migrateAdopt,
    socialMe, setSocialSettings, getFriends, sendFriendRequest, acceptFriendRequest, declineFriendRequest, cancelFriendRequest, removeFriend,
    getFeed, postEvent, deleteEvent, getEncouragements, encourage, markEncouragementsRead, deleteEncouragement,
    getGroups, createGroup, getGroup, renameGroup, deleteGroup, joinGroup, declineGroup, leaveGroup, inviteToGroup, removeGroupMember,
    getGroupDay, setGroupDayDone, addGroupComment, deleteGroupComment,
    getShares, createShare, refreshShare, deleteShare, getShare,
    pushSubscribe, pushUnsubscribe,
    fellowship
  };
})();
