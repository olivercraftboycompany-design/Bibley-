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
    pushSubscribe, pushUnsubscribe
  };
})();
