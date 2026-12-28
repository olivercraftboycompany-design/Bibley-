

CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, username_lower TEXT UNIQUE NOT NULL,
  display_name TEXT NOT NULL, password_salt TEXT NOT NULL, password_hash TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
  pw_v INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, device_label TEXT,
  created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, last_seen_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions (user_id);
CREATE TABLE IF NOT EXISTS user_sync_state (user_id TEXT NOT NULL, key TEXT NOT NULL, value_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL, PRIMARY KEY (user_id, key));
CREATE TABLE IF NOT EXISTS auth_failures (k TEXT PRIMARY KEY, count INTEGER NOT NULL, window_start INTEGER NOT NULL);

CREATE TABLE IF NOT EXISTS prayers (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active', visibility TEXT NOT NULL DEFAULT 'private', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS prayers_user ON prayers (user_id);
CREATE TABLE IF NOT EXISTS public_notes (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, verse_ref TEXT NOT NULL, body TEXT NOT NULL,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS public_notes_ref ON public_notes (verse_ref);
CREATE TABLE IF NOT EXISTS friendships (id TEXT PRIMARY KEY, requester_id TEXT NOT NULL, addressee_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS friendships_pair ON friendships (requester_id, addressee_id);

CREATE TABLE IF NOT EXISTS writings (id TEXT PRIMARY KEY, author_id TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, updated_by_id TEXT);
CREATE INDEX IF NOT EXISTS writings_updated ON writings (updated_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS writings_author ON writings (author_id, updated_at DESC);
CREATE TABLE IF NOT EXISTS writing_comments (id TEXT PRIMARY KEY, writing_id TEXT NOT NULL, author_id TEXT NOT NULL,
  body TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS writing_comments_w ON writing_comments (writing_id, created_at);
CREATE TABLE IF NOT EXISTS writing_editors (writing_id TEXT NOT NULL, user_id TEXT NOT NULL, added_at INTEGER NOT NULL,
  PRIMARY KEY (writing_id, user_id));
CREATE INDEX IF NOT EXISTS writing_editors_user ON writing_editors (user_id);

CREATE TABLE IF NOT EXISTS tab_people (username_lower TEXT PRIMARY KEY, username TEXT NOT NULL, display_name TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS migrations (user_id TEXT PRIMARY KEY, moved_at INTEGER NOT NULL, last_at INTEGER NOT NULL,
  runs INTEGER NOT NULL DEFAULT 1, sync_keys INTEGER NOT NULL DEFAULT 0, writings INTEGER NOT NULL DEFAULT 0);

CREATE TABLE IF NOT EXISTS ai_usage (user_id TEXT NOT NULL, day TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0,
  neurons REAL NOT NULL DEFAULT 0, PRIMARY KEY (user_id, day));
CREATE TABLE IF NOT EXISTS ai_budget (day TEXT PRIMARY KEY, neurons REAL NOT NULL DEFAULT 0, calls INTEGER NOT NULL DEFAULT 0,
  exhausted INTEGER NOT NULL DEFAULT 0);

CREATE TABLE IF NOT EXISTS ai_unlimited (user_id TEXT PRIMARY KEY, reason TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending',
  created_at INTEGER NOT NULL, decided_at INTEGER, decided_by TEXT);
CREATE INDEX IF NOT EXISTS ai_unlimited_status ON ai_unlimited (status, created_at);

CREATE TABLE IF NOT EXISTS daily_active (day TEXT NOT NULL, user_id TEXT NOT NULL, PRIMARY KEY (day, user_id));
CREATE TABLE IF NOT EXISTS rate_limits (k TEXT PRIMARY KEY, count INTEGER NOT NULL, window_start INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS users_created ON users (created_at);

CREATE TABLE IF NOT EXISTS ai_model_day (day TEXT NOT NULL, model TEXT NOT NULL, replies INTEGER NOT NULL DEFAULT 0,
  neurons REAL NOT NULL DEFAULT 0, PRIMARY KEY (day, model));

CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT, at INTEGER);

CREATE TABLE IF NOT EXISTS fs_profiles (user_id TEXT PRIMARY KEY, status TEXT NOT NULL DEFAULT '', show_online INTEGER NOT NULL DEFAULT 1,
  allow_community_dm INTEGER NOT NULL DEFAULT 1, calls_friends_only INTEGER NOT NULL DEFAULT 1, last_seen INTEGER NOT NULL DEFAULT 0,
  imported_at INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, avatar TEXT NOT NULL DEFAULT '');
CREATE UNIQUE INDEX IF NOT EXISTS friendships_pair_u ON friendships (min(requester_id, addressee_id), max(requester_id, addressee_id));
CREATE INDEX IF NOT EXISTS friendships_addr ON friendships (addressee_id, status);
CREATE INDEX IF NOT EXISTS friendships_req ON friendships (requester_id, status);
CREATE TABLE IF NOT EXISTS fs_chats (id TEXT PRIMARY KEY, kind TEXT NOT NULL, name TEXT NOT NULL DEFAULT '', topic TEXT NOT NULL DEFAULT '',
  owner_id TEXT, dm_key TEXT UNIQUE, note_id TEXT, created_at INTEGER NOT NULL, last_msg_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS fs_chat_members (chat_id TEXT NOT NULL, user_id TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'member',
  joined_at INTEGER NOT NULL, last_read_n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (chat_id, user_id));
CREATE INDEX IF NOT EXISTS fs_chat_members_user ON fs_chat_members (user_id);
CREATE TABLE IF NOT EXISTS fs_messages (n INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL UNIQUE, chat_id TEXT, channel_id TEXT,
  sender_id TEXT NOT NULL, body TEXT NOT NULL, verse_json TEXT, created_at INTEGER NOT NULL, att_json TEXT,
  reply_id TEXT, forward_text TEXT, edited_at INTEGER, deleted_at INTEGER, poll_json TEXT, activity_at INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS fs_messages_chat ON fs_messages (chat_id, n);
CREATE INDEX IF NOT EXISTS fs_messages_channel ON fs_messages (channel_id, n);
CREATE TABLE IF NOT EXISTS fs_communities (id TEXT PRIMARY KEY, name TEXT NOT NULL, about TEXT NOT NULL DEFAULT '', owner_id TEXT NOT NULL,
  member_count INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, last_post_at INTEGER NOT NULL DEFAULT 0,
  visibility TEXT NOT NULL DEFAULT 'public', icon TEXT);
CREATE INDEX IF NOT EXISTS fs_communities_pop ON fs_communities (member_count DESC, last_post_at DESC);
CREATE TABLE IF NOT EXISTS fs_community_members (community_id TEXT NOT NULL, user_id TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'member',
  joined_at INTEGER NOT NULL, PRIMARY KEY (community_id, user_id));
CREATE INDEX IF NOT EXISTS fs_community_members_user ON fs_community_members (user_id);
CREATE TABLE IF NOT EXISTS fs_channels (id TEXT PRIMARY KEY, community_id TEXT NOT NULL, name TEXT NOT NULL, topic TEXT NOT NULL DEFAULT '',
  position INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, last_post_at INTEGER NOT NULL DEFAULT 0,
  private INTEGER NOT NULL DEFAULT 0, announcement INTEGER NOT NULL DEFAULT 0, slow_seconds INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS fs_channels_com ON fs_channels (community_id, position);
CREATE TABLE IF NOT EXISTS fs_invites (code TEXT PRIMARY KEY, community_id TEXT NOT NULL, created_by TEXT NOT NULL, created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL DEFAULT 0, max_uses INTEGER NOT NULL DEFAULT 0, uses INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS fs_invites_com ON fs_invites (community_id, created_at);
CREATE TABLE IF NOT EXISTS fs_notes (id TEXT PRIMARY KEY, title TEXT NOT NULL, body TEXT NOT NULL DEFAULT '', owner_id TEXT NOT NULL, chat_id TEXT,
  version INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, updated_by TEXT);
CREATE TABLE IF NOT EXISTS fs_note_members (note_id TEXT NOT NULL, user_id TEXT NOT NULL, added_at INTEGER NOT NULL, PRIMARY KEY (note_id, user_id));
CREATE INDEX IF NOT EXISTS fs_note_members_user ON fs_note_members (user_id);
CREATE TABLE IF NOT EXISTS fs_note_presence (note_id TEXT NOT NULL, user_id TEXT NOT NULL, at INTEGER NOT NULL, caret INTEGER NOT NULL DEFAULT 0, sel_end INTEGER NOT NULL DEFAULT 0,
  typing_at INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (note_id, user_id));
CREATE TABLE IF NOT EXISTS fs_calls (id TEXT PRIMARY KEY, kind TEXT NOT NULL, chat_id TEXT, host_id TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'active',
  created_at INTEGER NOT NULL, ended_at INTEGER, note_id TEXT);
CREATE TABLE IF NOT EXISTS fs_call_members (call_id TEXT NOT NULL, user_id TEXT NOT NULL, state TEXT NOT NULL, invited_by TEXT, muted INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL, joined_at INTEGER, PRIMARY KEY (call_id, user_id));
CREATE INDEX IF NOT EXISTS fs_call_members_user ON fs_call_members (user_id, state);
CREATE TABLE IF NOT EXISTS fs_signals (n INTEGER PRIMARY KEY AUTOINCREMENT, call_id TEXT NOT NULL, from_id TEXT NOT NULL, to_id TEXT NOT NULL,
  kind TEXT NOT NULL, payload TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS fs_signals_to ON fs_signals (to_id, n);
CREATE INDEX IF NOT EXISTS fs_signals_at ON fs_signals (created_at);
CREATE TABLE IF NOT EXISTS fs_reading (user_id TEXT PRIMARY KEY, share INTEGER NOT NULL DEFAULT 1, version TEXT, book INTEGER, chapter INTEGER,
  verse INTEGER, at INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS ai_user_model_day (user_id TEXT NOT NULL, day TEXT NOT NULL, product TEXT NOT NULL, provider TEXT NOT NULL, model TEXT NOT NULL,
  requests INTEGER NOT NULL DEFAULT 0, neurons REAL NOT NULL DEFAULT 0, PRIMARY KEY (user_id, day, product, provider, model));
CREATE INDEX IF NOT EXISTS ai_user_model_day_day ON ai_user_model_day (day);
CREATE TABLE IF NOT EXISTS ai_user_limits (user_id TEXT PRIMARY KEY, daily_requests INTEGER, daily_neurons REAL, blocked INTEGER NOT NULL DEFAULT 0,
  note TEXT NOT NULL DEFAULT '', updated_at INTEGER NOT NULL, updated_by TEXT);
CREATE TABLE IF NOT EXISTS admin_audit (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, admin TEXT NOT NULL, action TEXT NOT NULL, target_user_id TEXT, detail TEXT);
CREATE INDEX IF NOT EXISTS daily_active_user ON daily_active (user_id, day);

CREATE TABLE IF NOT EXISTS fs_roles (id TEXT PRIMARY KEY, community_id TEXT NOT NULL, name TEXT NOT NULL, color TEXT NOT NULL, powers TEXT NOT NULL, UNIQUE(community_id,name COLLATE NOCASE));
CREATE TABLE IF NOT EXISTS fs_member_roles (community_id TEXT NOT NULL, user_id TEXT NOT NULL, role_id TEXT NOT NULL, PRIMARY KEY(community_id,user_id,role_id));
CREATE TABLE IF NOT EXISTS fs_channel_roles (channel_id TEXT NOT NULL, role_id TEXT NOT NULL, PRIMARY KEY(channel_id,role_id));
CREATE TABLE IF NOT EXISTS fs_channel_members (channel_id TEXT NOT NULL, user_id TEXT NOT NULL, PRIMARY KEY(channel_id,user_id));
CREATE TABLE IF NOT EXISTS fs_bans (community_id TEXT NOT NULL, user_id TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY(community_id,user_id));
CREATE TABLE IF NOT EXISTS fs_slow_mode (channel_id TEXT NOT NULL,user_id TEXT NOT NULL,last_post INTEGER NOT NULL,PRIMARY KEY(channel_id,user_id));
CREATE TABLE IF NOT EXISTS fs_reactions (message_id TEXT NOT NULL,user_id TEXT NOT NULL,reaction TEXT NOT NULL,PRIMARY KEY(message_id,user_id,reaction));
CREATE TABLE IF NOT EXISTS fs_votes (message_id TEXT NOT NULL,user_id TEXT NOT NULL,choice INTEGER NOT NULL,PRIMARY KEY(message_id,user_id));
CREATE TABLE IF NOT EXISTS fs_reports (id TEXT PRIMARY KEY, community_id TEXT, channel_id TEXT, message_id TEXT, reporter_id TEXT NOT NULL, path TEXT NOT NULL, reason TEXT NOT NULL, excerpt TEXT, created_at INTEGER NOT NULL, resolved_at INTEGER);
CREATE INDEX IF NOT EXISTS fs_reports_inbox ON fs_reports(community_id,path,created_at);
CREATE TABLE IF NOT EXISTS fs_pings (id TEXT PRIMARY KEY, community_id TEXT NOT NULL, label TEXT NOT NULL, role_id TEXT NOT NULL, UNIQUE(community_id,label COLLATE NOCASE));
CREATE TABLE IF NOT EXISTS fs_mentions (message_id TEXT NOT NULL,user_id TEXT NOT NULL,channel_id TEXT NOT NULL,community_id TEXT NOT NULL,created_at INTEGER NOT NULL,PRIMARY KEY(user_id,message_id));
CREATE INDEX IF NOT EXISTS fs_mentions_channel ON fs_mentions(user_id,channel_id,created_at);
