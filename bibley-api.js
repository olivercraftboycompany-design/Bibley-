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
  const adminUsers = c => api(c, "GET", "/api/admin/users");
  const adminSetLimits = (c, userId, body) => api(c, "POST", "/api/admin/users/" + enc(userId) + "/limits", body);
  const adminReports = (c, status) => api(c, "GET", "/api/admin/reports" + (status ? "?status=" + enc(status) : ""));
  const adminReportAct = (c, id, body) => api(c, "POST", "/api/admin/reports/" + enc(id), body);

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

  const FS_ACC = "bibley_account_v1";
  const FS_ICE = [{ urls: "stun:stun.l.google.com:19302" }, { urls: "stun:stun.cloudflare.com:3478" }];
  function fsAcc() { try { const a = JSON.parse(localStorage.getItem(FS_ACC) || "null"); return a && a.token && a.user ? a : null; } catch (e) { return null; } }
  function fsErr(msg, status, extra) { const e = new Error(msg); e.status = status; return Object.assign(e, extra || {}); }
  async function fsCall(method, path, body, opts) {
    const o = opts || {}, a = o.anon ? null : fsAcc();
    if (!o.anon && !a) throw fsErr("Choose a username to use Fellowship.", 401, { signedOut: true });
    if (a && a.srv !== "cf") throw fsErr("Your Bibley account is still moving to the new server. Open Settings, Account and Cloud Sync, then come back.", 401, { signedOut: true, moving: true });
    let r;
    try { r = await send(BASE, { token: a ? a.token : null, keepalive: o.keepalive ? true : undefined, signal: o.signal }, method, "/api/fs" + path, body); }
    catch (e) { throw fsErr("You're offline. Fellowship needs a connection.", 0, { offline: true }); }
    let j = null; try { j = await r.json(); } catch (e) {}
    if (r.ok && j && j.ok !== false) { if (window.BibleyAvatars) window.BibleyAvatars.learn(j); return j; }
    throw fsErr((j && j.error) || "Server error " + r.status, r.status, { data: j, signedOut: r.status === 401 });
  }
  const fsQs = o => Object.keys(o).filter(k => o[k] != null && o[k] !== "").map(k => enc(k) + "=" + enc(o[k])).join("&");
  const fsGet = (path, q) => fsCall("GET", path + (q && fsQs(q) ? "?" + fsQs(q) : ""));
  const fsPost = (path, body, o) => fsCall("POST", path, body || {}, o);

  async function fsSession() {
    const a = fsAcc();
    if (!a) return { signedIn: false };
    if (a.srv !== "cf") return { signedIn: false, moving: true };
    try { const j = await fsGet("/me"); return { signedIn: true, user: j.user, profile: j.profile }; }
    catch (e) { if (e.status === 401) return { signedIn: false, expired: true }; throw e; }
  }
  async function fsCreateAccount(b) {
    const j = await fsCall("POST", "/account", { username: String(b && b.username || "").replace(/^@/, "").trim(), display_name: String(b && b.name || "").trim() }, { anon: true });
    const next = { token: j.token, user: j.user, srv: "cf" };
    if (window.BibleySync && window.BibleySync.adopt) window.BibleySync.adopt(next);
    else try { localStorage.setItem(FS_ACC, JSON.stringify(Object.assign({ auto: true, since: Date.now() }, next))); } catch (e) {}
    return fsSession();
  }
  const fsMsgBody = b => { const o = { text: b && b.text || "", verse: b && b.verse || null }; if (b && b.replyTo) { o.replyTo = b.replyTo; o.replyPing = b.replyPing !== false; } return o; };
  const fsMsgPath = (w, id) => (w && w.chat ? "/chats/" + enc(w.chat) : "/communities/" + enc(w.community) + "/channels/" + enc(w.channel)) + "/message/" + enc(id);
  async function fsOpenDirect(username) { return fsPost("/chats/direct", { username }); }
  async function fsNoteForChat(chatId) { return fsPost("/notes/for-chat", { chatId }); }
  const fsCallId = id => "/calls/" + enc(id);
  const fsCode = c => { const m = String(c || "").trim().match(/(?:[?&#]invite=|\/invite\/)?([a-z0-9]{6,16})\/?$/i); return m ? m[1].toLowerCase() : String(c || "").trim(); };
  // 10.11: one round trip for everything Fellowship shows first. A Worker without /bootstrap yet (404) gets the same data from the old
  // endpoints, all at once instead of one after another.
  async function fsBootstrap() {
    try { return await fsGet("/bootstrap"); }
    catch (e) {
      if (e.status !== 404 && e.status !== 405) throw e;
      const [me, chats, friends, coms, notes] = await Promise.all([fsGet("/me"), fsGet("/chats"), fsGet("/friends"), fsGet("/communities"), fsGet("/notes")]);
      return { ok: true, legacy: true, user: me.user, profile: me.profile, chats: chats.chats, friends: { friends: friends.friends, requests: friends.requests, blocked: friends.blocked || [] },
        communities: coms.communities.filter(k => k.joined), notes: notes.notes };
    }
  }

  const fellowship = {
    iceServers: FS_ICE,
    hasAccount: () => { const a = fsAcc(); return !!(a && a.srv === "cf"); },
    accountId: () => { const a = fsAcc(); return a && a.user ? a.user.id : null; },
    session: fsSession,
    createAccount: fsCreateAccount,
    getProfile: () => fsGet("/me").then(j => j.profile),
    saveProfile: patch => fsCall("PATCH", "/me", patch || {}).then(j => j.profile),
    importFriends: force => fsPost("/friends/import", { force: !!force }),

    getFriends: () => fsGet("/friends"),
    searchUsers: q => fsGet("/users/search", { q: String(q || "").trim() }).then(j => j.users),
    sendFriendRequest: username => fsPost("/friends/requests", { username: String(username || "").replace(/^@/, "") }),
    acceptFriendRequest: id => fsPost("/friends/requests/" + enc(id) + "/accept"),
    declineFriendRequest: id => fsPost("/friends/requests/" + enc(id) + "/decline"),
    cancelFriendRequest: id => fsCall("DELETE", "/friends/requests/" + enc(id)),
    removeFriend: username => fsCall("DELETE", "/friends/" + enc(username)),
    blockUser: username => fsPost("/friends/" + enc(username) + "/block"),
    unblockUser: username => fsPost("/friends/" + enc(username) + "/unblock"),

    getChats: () => fsGet("/chats").then(j => j.chats),
    getChat: (id, after) => fsGet("/chats/" + enc(id), { after }),
    markChatRead: (id, n) => n ? fsPost("/chats/" + enc(id) + "/read", { n }) : Promise.resolve(true),
    sendMessage: (chatId, body) => fsPost("/chats/" + enc(chatId) + "/messages", fsMsgBody(body)).then(j => j.message),
    openDirectChat: fsOpenDirect,
    // group chats were retired 2026-12-25 (the Worker answers 410 groups_retired); groups live in servers now

    bootstrap: fsBootstrap,
    getCommunities: q => fsGet("/communities", { q }).then(j => j.communities),
    getPublicCommunities: q => fsGet("/communities/public", { q }).then(j => j.communities).catch(e => { if (e.status === 404 || e.status === 405) return fsGet("/communities", { q }).then(j => j.communities.filter(k => !k.joined)); throw e; }),
    updateCommunity: (id, patch) => fsCall("PATCH", "/communities/" + enc(id), patch || {}),
    createInvite: (id, o) => fsPost("/communities/" + enc(id) + "/invites", o || {}),
    getInvites: id => fsGet("/communities/" + enc(id) + "/invites").then(j => j.invites),
    getInvite: code => fsGet("/invites/" + enc(fsCode(code))),
    joinByInvite: code => fsPost("/invites/" + enc(fsCode(code)) + "/join"),
    revokeInvite: code => fsCall("DELETE", "/invites/" + enc(fsCode(code))),
    inviteCode: fsCode,
    getCommunity: id => fsGet("/communities/" + enc(id)),
    getCommunityMembers: id => fsGet("/communities/" + enc(id) + "/members"),
    // "Currently on": { version, book (USFM code), chapter, verse }; the Worker ignores it while Share what I'm reading is off
    setReading: (pos, keepalive) => fsCall("POST", "/reading", pos, keepalive ? { keepalive: true } : undefined),
    clearReading: () => fsCall("DELETE", "/reading"),
    createCommunity: body => fsPost("/communities", body),
    deleteCommunity: id => fsCall("DELETE", "/communities/" + enc(id)),
    addChannel: (id, body) => fsPost("/communities/" + enc(id) + "/channels", body),
    getChannel: (communityId, channelId, after) => fsGet("/communities/" + enc(communityId) + "/channels/" + enc(channelId), { after }),
    postToChannel: (communityId, channelId, body) => fsPost("/communities/" + enc(communityId) + "/channels/" + enc(channelId) + "/messages", fsMsgBody(body)).then(j => j.message),
    // 2026-12-28 Fellowship v2. where = { chat: id } or { community: id, channel: id }; DELETE routes carry no body
    editMessage: (where, id, text) => fsCall("PATCH", fsMsgPath(where, id), { text: String(text == null ? "" : text) }).then(j => j.message),
    deleteMessage: (where, id) => fsCall("DELETE", fsMsgPath(where, id)),
    react: (where, id, emoji, on) => on === false ? fsCall("DELETE", fsMsgPath(where, id) + "/reactions/" + enc(emoji)) : fsCall("PUT", fsMsgPath(where, id) + "/reactions/" + enc(emoji)),
    reactions: (where, id) => fsGet(fsMsgPath(where, id) + "/reactions"),
    markChannelRead: (communityId, channelId, n) => n ? fsPost("/communities/" + enc(communityId) + "/channels/" + enc(channelId) + "/read", { n }) : Promise.resolve(true),
    mentions: () => fsGet("/mentions"),
    report: body => fsPost("/reports", body || {}),
    getRoles: id => fsGet("/communities/" + enc(id) + "/roles"),
    createRole: (id, body) => fsPost("/communities/" + enc(id) + "/roles", body || {}).then(j => j.role),
    updateRole: (id, roleId, body) => fsCall("PATCH", "/communities/" + enc(id) + "/roles/" + enc(roleId), body || {}).then(j => j.role),
    deleteRole: (id, roleId) => fsCall("DELETE", "/communities/" + enc(id) + "/roles/" + enc(roleId)),
    setMemberPerms: (id, perms) => fsCall("PATCH", "/communities/" + enc(id) + "/roles/member", { perms: perms || [] }),
    setMemberRole: (id, username, role) => fsCall("PATCH", "/communities/" + enc(id) + "/members/" + enc(username), { role }),
    giveRole: (id, username, roleId, on) => fsCall(on === false ? "DELETE" : "PUT", "/communities/" + enc(id) + "/members/" + enc(username) + "/roles/" + enc(roleId)),
    kickMember: (id, username) => fsPost("/communities/" + enc(id) + "/members/" + enc(username) + "/kick"),
    banMember: (id, username, reason) => fsPost("/communities/" + enc(id) + "/members/" + enc(username) + "/ban", { reason: reason || "" }),
    getBans: id => fsGet("/communities/" + enc(id) + "/bans").then(j => j.bans),
    unban: (id, username) => fsCall("DELETE", "/communities/" + enc(id) + "/bans/" + enc(username)),
    joinCommunity: id => fsPost("/communities/" + enc(id) + "/join"),
    leaveCommunity: id => fsPost("/communities/" + enc(id) + "/leave"),

    getNotes: () => fsGet("/notes").then(j => j.notes),
    getNote: id => fsGet("/notes/" + enc(id)),
    saveNote: (id, patch) => fsCall("PATCH", "/notes/" + enc(id), patch || {}),
    createNote: body => fsPost("/notes", body),
    noteForChat: fsNoteForChat,
    noteForFriend: async username => fsNoteForChat((await fsOpenDirect(username)).id),
    addNoteCollaborator: (id, username) => fsPost("/notes/" + enc(id) + "/members", { username }),
    removeNoteCollaborator: (id, username) => fsCall("DELETE", "/notes/" + enc(id) + "/members/" + enc(username)),
    deleteNote: id => fsCall("DELETE", "/notes/" + enc(id)),
    liveNote: (id, body) => fsPost("/notes/" + enc(id) + "/live", body || {}),
    // 10.12 real-time Fellowship: a WebSocket for one room ("chat:<id>" or "channel:<id>"); the session token rides in the
    // subprotocol list (browsers can't set headers on a WebSocket, and a URL would end up in logs)
    liveSocket: room => { const a = fsAcc(); if (!a || a.srv !== "cf" || !/^[a-f0-9]{64}$/i.test(a.token || "") || typeof WebSocket !== "function") return null; return new WebSocket(BASE.replace(/^http/, "ws") + "/ws/fellowship/" + enc(room), ["bibley", "bt." + a.token]); },
    shareNote: (id, body) => fsPost("/notes/" + enc(id) + "/share", body || {}),

    shareTargets: () => fsGet("/share-targets"),
    shareVerse: async (target, verse, text) => {
      const t = target || {}, v = verse || {};
      const vr = { ref: v.ref, text: v.text, b: v.b, c: v.c, v: v.v, version: v.version || "" };
      if (t.type === "friend") { const c = await fsOpenDirect(t.id); await fsPost("/chats/" + enc(c.id) + "/messages", { text: text || "", verse: vr }); return { kind: "chat", id: c.id }; }
      if (t.type === "group") { await fsPost("/chats/" + enc(t.id) + "/messages", { text: text || "", verse: vr }); return { kind: "chat", id: t.id }; }
      if (t.type === "channel") { const i = String(t.id).indexOf(":"), kid = String(t.id).slice(0, i), cid = String(t.id).slice(i + 1); await fsPost("/communities/" + enc(kid) + "/channels/" + enc(cid) + "/messages", { text: text || "", verse: vr }); return { kind: "channel", id: kid, channel: cid }; }
      if (t.type === "note") { await fsPost("/notes/" + enc(t.id) + "/append", { text: text || "", verse: vr }); return { kind: "note", id: t.id }; }
      throw fsErr("Choose where to share.", 400);
    },

    poll: q => fsGet("/poll", q),
    startCall: target => fsPost("/calls", { type: target && target.type === "group" ? "group" : "friend", id: target && target.id }),
    acceptCall: id => fsPost(fsCallId(id) + "/accept"),
    declineCall: id => fsPost(fsCallId(id) + "/decline"),
    endCall: (id, o) => fsPost(fsCallId(id) + "/leave", {}, o),
    addToCall: (id, username) => fsPost(fsCallId(id) + "/invite", { username }),
    setMuted: (id, muted) => fsPost(fsCallId(id) + "/mute", { muted: !!muted }),
    signal: (id, to, kind, payload) => fsPost(fsCallId(id) + "/signal", { to, kind, payload }),
    syncPassage: (id, verse) => fsPost(fsCallId(id) + "/signal", { to: "*", kind: "sync", payload: { id: Math.random().toString(36).slice(2, 12), verse } }),
    activeCall: () => fsGet("/calls/current").then(j => j.call),
    callNotebook: (id, title) => fsPost(fsCallId(id) + "/notebook", { title: title || "" })
  };

  window.BibleyAPI = {
    BASE, OLD_BASE, SOCIAL_BASE, PUSH_BASE, send,
    register, login, logout, me, changePassword, deleteAccount, scopedToken,
    syncPull, syncPush, backup,
    getWritings, getWriting, createWriting, saveWriting, deleteWriting, addWritingComment, deleteWritingComment, addWritingEditor, removeWritingEditor, lookupUser,
    aiQuota, aiChat, aiAskUnlimited, adminStats, adminRequests, adminDecide, adminUsers, adminSetLimits, adminReports, adminReportAct,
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
