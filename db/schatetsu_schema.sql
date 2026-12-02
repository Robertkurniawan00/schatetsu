-- =============================================================================
-- Schatetsu — Database Schema
-- Polyglot Language Learning Fighting Game
-- SQLite 3 Compatible
-- =============================================================================

-- ---------------------------------------------------------------------------
-- PRAGMAS — Performance & integrity settings
-- ---------------------------------------------------------------------------
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA encoding = 'UTF-8';

-- ---------------------------------------------------------------------------
-- TABLE: players
-- Player profiles with XP, level, and win/loss tracking
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS players (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    name            TEXT    UNIQUE NOT NULL,
    display_name    TEXT,
    password_hash   TEXT,
    salt            TEXT,
    is_guest        BOOLEAN DEFAULT TRUE,
    privacy_mode    TEXT    DEFAULT 'private',
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
    total_xp        INTEGER DEFAULT 0,
    level           INTEGER DEFAULT 1,
    wins            INTEGER DEFAULT 0,
    losses          INTEGER DEFAULT 0,
    draws           INTEGER DEFAULT 0,
    current_streak  INTEGER DEFAULT 0,
    max_streak      INTEGER DEFAULT 0,
    total_battles   INTEGER DEFAULT 0,
    total_quizzes   INTEGER DEFAULT 0,
    total_correct   INTEGER DEFAULT 0,
    play_time_secs  INTEGER DEFAULT 0,
    preferred_lang  TEXT    DEFAULT 'id',  -- 'en' or 'id'
    avatar_url      TEXT,
    selected_char   INTEGER DEFAULT 1,
    title           TEXT    DEFAULT 'Beginner',
    is_active       BOOLEAN DEFAULT TRUE
);

-- ---------------------------------------------------------------------------
-- TABLE: user_sessions
-- Private per-user cryptographic session isolation
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS user_sessions (
    token_hash      TEXT PRIMARY KEY,
    player_id       INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
    expires_at      DATETIME NOT NULL
);

-- ---------------------------------------------------------------------------
-- TABLE: learning_progress
-- Tracks SRS (Spaced Repetition System) data per player per item
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS learning_progress (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    player_id       INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    item_type       TEXT    NOT NULL,  -- 'hiragana', 'katakana', 'vocabulary', 'kanji', 'grammar'
    item_key        TEXT    NOT NULL,  -- the character / word / kanji / pattern
    times_seen      INTEGER DEFAULT 0,
    times_correct   INTEGER DEFAULT 0,
    times_incorrect INTEGER DEFAULT 0,
    avg_response_ms INTEGER DEFAULT 0,
    best_response_ms INTEGER,
    ease_factor     REAL    DEFAULT 2.5,
    interval_days   REAL    DEFAULT 0,
    repetition      INTEGER DEFAULT 0,
    next_review     DATETIME,
    last_seen       DATETIME,
    first_seen      DATETIME DEFAULT CURRENT_TIMESTAMP,
    mastered        BOOLEAN DEFAULT FALSE,
    mastered_at     DATETIME,
    UNIQUE(player_id, item_type, item_key)
);

-- ---------------------------------------------------------------------------
-- TABLE: battles
-- Full battle history with detailed stats
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS battles (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    player_id       INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    player_char_id  INTEGER NOT NULL,
    cpu_char_id     INTEGER NOT NULL,
    opponent_name   TEXT    DEFAULT 'CPU',
    result          TEXT    NOT NULL CHECK(result IN ('win', 'loss', 'draw', 'forfeit')),
    rounds_played   INTEGER DEFAULT 0,
    rounds_won      INTEGER DEFAULT 0,
    rounds_lost     INTEGER DEFAULT 0,
    total_questions  INTEGER DEFAULT 0,
    correct_answers  INTEGER DEFAULT 0,
    accuracy        REAL    DEFAULT 0.0,
    max_combo       INTEGER DEFAULT 0,
    total_damage    INTEGER DEFAULT 0,
    damage_taken    INTEGER DEFAULT 0,
    xp_earned       INTEGER DEFAULT 0,
    difficulty      TEXT    DEFAULT 'normal',  -- 'easy', 'normal', 'hard', 'extreme'
    game_mode       TEXT    DEFAULT 'story',   -- 'story', 'versus', 'practice', 'survival'
    duration_secs   INTEGER DEFAULT 0,
    fought_at       DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ---------------------------------------------------------------------------
-- TABLE: quiz_log
-- Detailed log of every quiz answer for analytics
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS quiz_log (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    player_id       INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    battle_id       INTEGER REFERENCES battles(id) ON DELETE SET NULL,
    item_type       TEXT    NOT NULL,
    item_key        TEXT    NOT NULL,
    question_text   TEXT,
    player_answer   TEXT,
    correct_answer  TEXT,
    correct         BOOLEAN NOT NULL,
    response_ms     INTEGER NOT NULL DEFAULT 0,
    combo_count     INTEGER DEFAULT 0,
    damage_dealt    INTEGER DEFAULT 0,
    context         TEXT    DEFAULT 'battle',  -- 'battle', 'practice', 'review', 'srs'
    answered_at     DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ---------------------------------------------------------------------------
-- TABLE: achievements
-- Unlockable achievements / badges
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS achievements (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    player_id       INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    achievement_key TEXT    NOT NULL,
    achievement_name TEXT,
    description     TEXT,
    category        TEXT    DEFAULT 'general',  -- 'general', 'battle', 'learning', 'combo', 'mastery'
    xp_reward       INTEGER DEFAULT 0,
    icon            TEXT,
    unlocked_at     DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(player_id, achievement_key)
);

-- ---------------------------------------------------------------------------
-- TABLE: unlocked_characters
-- Which fighter characters each player has unlocked
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS unlocked_characters (
    player_id       INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    character_id    INTEGER NOT NULL,
    unlocked_at     DATETIME DEFAULT CURRENT_TIMESTAMP,
    affinity_xp     INTEGER DEFAULT 0,
    times_used      INTEGER DEFAULT 0,
    wins_with       INTEGER DEFAULT 0,
    PRIMARY KEY(player_id, character_id)
);

-- ---------------------------------------------------------------------------
-- TABLE: daily_challenges
-- Daily / weekly challenge tracking
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS daily_challenges (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    player_id       INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    challenge_type  TEXT    NOT NULL,  -- 'daily_quiz', 'daily_battle', 'weekly_master'
    challenge_data  TEXT,              -- JSON challenge parameters
    target_count    INTEGER DEFAULT 1,
    current_count   INTEGER DEFAULT 0,
    completed       BOOLEAN DEFAULT FALSE,
    xp_reward       INTEGER DEFAULT 50,
    issued_at       DATETIME DEFAULT CURRENT_TIMESTAMP,
    expires_at      DATETIME,
    completed_at    DATETIME
);

-- ---------------------------------------------------------------------------
-- TABLE: sessions
-- Play session tracking for analytics
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sessions (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    player_id       INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    started_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
    ended_at        DATETIME,
    duration_secs   INTEGER DEFAULT 0,
    battles_played  INTEGER DEFAULT 0,
    quizzes_taken   INTEGER DEFAULT 0,
    xp_earned       INTEGER DEFAULT 0,
    items_reviewed  INTEGER DEFAULT 0,
    items_learned   INTEGER DEFAULT 0
);

-- ---------------------------------------------------------------------------
-- TABLE: settings
-- Per-player configurable settings (key-value)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS settings (
    player_id       INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    setting_key     TEXT    NOT NULL,
    setting_value   TEXT,
    updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY(player_id, setting_key)
);

-- ---------------------------------------------------------------------------
-- TABLE: multiplayer_rooms
-- For future WebSocket multiplayer quiz battles
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS multiplayer_rooms (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    room_code       TEXT    UNIQUE NOT NULL,
    host_player_id  INTEGER REFERENCES players(id) ON DELETE SET NULL,
    status          TEXT    DEFAULT 'waiting',  -- 'waiting', 'playing', 'finished'
    max_players     INTEGER DEFAULT 2,
    current_players INTEGER DEFAULT 0,
    game_mode       TEXT    DEFAULT 'quiz_battle',
    quiz_type       TEXT,
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
    started_at      DATETIME,
    finished_at     DATETIME
);

-- ---------------------------------------------------------------------------
-- TABLE: multiplayer_participants
-- Players within a multiplayer room
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS multiplayer_participants (
    room_id         INTEGER NOT NULL REFERENCES multiplayer_rooms(id) ON DELETE CASCADE,
    player_id       INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    score           INTEGER DEFAULT 0,
    correct_count   INTEGER DEFAULT 0,
    is_ready        BOOLEAN DEFAULT FALSE,
    joined_at       DATETIME DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY(room_id, player_id)
);

-- ---------------------------------------------------------------------------
-- INDEXES — Query performance
-- ---------------------------------------------------------------------------

-- Players
CREATE INDEX IF NOT EXISTS idx_players_name ON players(name);
CREATE INDEX IF NOT EXISTS idx_players_level ON players(level DESC);
CREATE INDEX IF NOT EXISTS idx_players_xp ON players(total_xp DESC);

-- Learning progress
CREATE INDEX IF NOT EXISTS idx_lp_player ON learning_progress(player_id);
CREATE INDEX IF NOT EXISTS idx_lp_player_type ON learning_progress(player_id, item_type);
CREATE INDEX IF NOT EXISTS idx_lp_next_review ON learning_progress(player_id, next_review);
CREATE INDEX IF NOT EXISTS idx_lp_mastered ON learning_progress(player_id, mastered);

-- Battles
CREATE INDEX IF NOT EXISTS idx_battles_player ON battles(player_id);
CREATE INDEX IF NOT EXISTS idx_battles_fought ON battles(fought_at DESC);
CREATE INDEX IF NOT EXISTS idx_battles_result ON battles(player_id, result);

-- Quiz log
CREATE INDEX IF NOT EXISTS idx_quiz_player ON quiz_log(player_id);
CREATE INDEX IF NOT EXISTS idx_quiz_item ON quiz_log(player_id, item_type, item_key);
CREATE INDEX IF NOT EXISTS idx_quiz_time ON quiz_log(answered_at DESC);
CREATE INDEX IF NOT EXISTS idx_quiz_correct ON quiz_log(player_id, correct);

-- Achievements
CREATE INDEX IF NOT EXISTS idx_achievements_player ON achievements(player_id);
CREATE INDEX IF NOT EXISTS idx_achievements_key ON achievements(achievement_key);

-- Daily challenges
CREATE INDEX IF NOT EXISTS idx_daily_player ON daily_challenges(player_id);
CREATE INDEX IF NOT EXISTS idx_daily_expires ON daily_challenges(expires_at);

-- Sessions
CREATE INDEX IF NOT EXISTS idx_sessions_player ON sessions(player_id);
CREATE INDEX IF NOT EXISTS idx_sessions_time ON sessions(started_at DESC);

-- Multiplayer
CREATE INDEX IF NOT EXISTS idx_rooms_code ON multiplayer_rooms(room_code);
CREATE INDEX IF NOT EXISTS idx_rooms_status ON multiplayer_rooms(status);

-- ---------------------------------------------------------------------------
-- VIEWS — Convenient query shortcuts
-- ---------------------------------------------------------------------------

-- Leaderboard view (top players by XP)
CREATE VIEW IF NOT EXISTS v_leaderboard AS
SELECT
    p.id,
    p.name,
    p.display_name,
    p.total_xp,
    p.level,
    p.wins,
    p.losses,
    p.current_streak,
    p.max_streak,
    CASE WHEN (p.wins + p.losses) > 0
         THEN ROUND(CAST(p.wins AS REAL) / (p.wins + p.losses) * 100, 1)
         ELSE 0.0 END AS win_rate,
    (SELECT COUNT(*) FROM learning_progress lp
     WHERE lp.player_id = p.id AND lp.mastered = TRUE) AS items_mastered
FROM players p
WHERE p.is_active = TRUE
ORDER BY p.total_xp DESC;

-- Player detailed stats view
CREATE VIEW IF NOT EXISTS v_player_stats AS
SELECT
    p.id AS player_id,
    p.name,
    p.level,
    p.total_xp,
    p.wins,
    p.losses,
    p.total_battles,
    p.total_quizzes,
    p.total_correct,
    CASE WHEN p.total_quizzes > 0
         THEN ROUND(CAST(p.total_correct AS REAL) / p.total_quizzes * 100, 1)
         ELSE 0.0 END AS overall_accuracy,
    (SELECT COUNT(*) FROM learning_progress lp
     WHERE lp.player_id = p.id AND lp.mastered = TRUE) AS total_mastered,
    (SELECT COUNT(*) FROM learning_progress lp
     WHERE lp.player_id = p.id AND lp.item_type = 'hiragana' AND lp.mastered = TRUE) AS hiragana_mastered,
    (SELECT COUNT(*) FROM learning_progress lp
     WHERE lp.player_id = p.id AND lp.item_type = 'katakana' AND lp.mastered = TRUE) AS katakana_mastered,
    (SELECT COUNT(*) FROM learning_progress lp
     WHERE lp.player_id = p.id AND lp.item_type = 'vocabulary' AND lp.mastered = TRUE) AS vocab_mastered,
    (SELECT COUNT(*) FROM learning_progress lp
     WHERE lp.player_id = p.id AND lp.item_type = 'kanji' AND lp.mastered = TRUE) AS kanji_mastered,
    (SELECT COUNT(*) FROM learning_progress lp
     WHERE lp.player_id = p.id AND lp.item_type = 'grammar' AND lp.mastered = TRUE) AS grammar_mastered,
    (SELECT COUNT(*) FROM unlocked_characters uc
     WHERE uc.player_id = p.id) AS characters_unlocked,
    (SELECT COUNT(*) FROM achievements a
     WHERE a.player_id = p.id) AS achievements_earned
FROM players p;

-- SRS review queue view (items due for review, most urgent first)
CREATE VIEW IF NOT EXISTS v_srs_queue AS
SELECT
    lp.player_id,
    lp.item_type,
    lp.item_key,
    lp.times_seen,
    lp.times_correct,
    lp.ease_factor,
    lp.interval_days,
    lp.next_review,
    lp.last_seen,
    lp.mastered,
    CASE
        WHEN lp.next_review IS NULL THEN 1          -- never reviewed = top priority
        WHEN lp.next_review <= datetime('now') THEN 2  -- overdue
        ELSE 3                                        -- not yet due
    END AS urgency,
    CASE
        WHEN lp.next_review IS NULL THEN 999999
        ELSE CAST((julianday('now') - julianday(lp.next_review)) * 1440 AS INTEGER)
    END AS minutes_overdue
FROM learning_progress lp
WHERE lp.mastered = FALSE
ORDER BY urgency ASC, minutes_overdue DESC;

-- Recent activity view
CREATE VIEW IF NOT EXISTS v_recent_activity AS
SELECT
    'battle' AS activity_type,
    b.player_id,
    b.result AS detail,
    b.xp_earned,
    b.fought_at AS activity_time
FROM battles b
UNION ALL
SELECT
    'achievement' AS activity_type,
    a.player_id,
    a.achievement_key AS detail,
    a.xp_reward AS xp_earned,
    a.unlocked_at AS activity_time
FROM achievements a
ORDER BY activity_time DESC;

-- ---------------------------------------------------------------------------
-- TRIGGERS — Auto-update computed fields
-- ---------------------------------------------------------------------------

-- Update player updated_at on any change
CREATE TRIGGER IF NOT EXISTS trg_player_updated
AFTER UPDATE ON players
FOR EACH ROW
BEGIN
    UPDATE players SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
END;

-- Update mastered status when accuracy is high enough
CREATE TRIGGER IF NOT EXISTS trg_check_mastery
AFTER UPDATE OF times_correct ON learning_progress
FOR EACH ROW
WHEN NEW.times_seen >= 5 AND NEW.times_correct >= 4
     AND CAST(NEW.times_correct AS REAL) / NEW.times_seen >= 0.9
     AND NEW.ease_factor >= 2.5
     AND NEW.mastered = FALSE
BEGIN
    UPDATE learning_progress
    SET mastered = TRUE, mastered_at = CURRENT_TIMESTAMP
    WHERE id = NEW.id;
END;

-- Increment player total_battles after a battle is recorded
CREATE TRIGGER IF NOT EXISTS trg_battle_count
AFTER INSERT ON battles
FOR EACH ROW
BEGIN
    UPDATE players
    SET total_battles = total_battles + 1
    WHERE id = NEW.player_id;
END;

-- ---------------------------------------------------------------------------
-- SEED DATA — Default achievements
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS achievement_definitions (
    achievement_key TEXT PRIMARY KEY,
    name            TEXT NOT NULL,
    description     TEXT,
    category        TEXT DEFAULT 'general',
    icon            TEXT,
    xp_reward       INTEGER DEFAULT 50,
    requirement     TEXT   -- JSON describing unlock condition
);

INSERT OR IGNORE INTO achievement_definitions (achievement_key, name, description, category, icon, xp_reward) VALUES
    ('first_battle',      'First Fight',          'Complete your first battle',                     'battle',   '⚔️', 50),
    ('first_win',         'Victory!',             'Win your first battle',                          'battle',   '🏆', 100),
    ('win_streak_5',      'On Fire',              'Win 5 battles in a row',                         'battle',   '🔥', 200),
    ('win_streak_10',     'Unstoppable',          'Win 10 battles in a row',                        'battle',   '💪', 500),
    ('perfect_battle',    'Perfect',              'Win a battle with 100% accuracy',                'battle',   '💎', 300),
    ('hiragana_master',   'Hiragana Master',      'Master all basic hiragana characters',           'mastery',  '🎌', 500),
    ('katakana_master',   'Katakana Master',      'Master all basic katakana characters',           'mastery',  '🎏', 500),
    ('vocab_50',          'Word Collector',       'Learn 50 vocabulary words',                      'learning', '📚', 200),
    ('vocab_100',         'Linguist',             'Learn 100 vocabulary words',                     'learning', '📖', 400),
    ('vocab_200',         'Wordsmith',            'Learn 200 vocabulary words',                     'learning', '🏅', 800),
    ('kanji_10',          'Kanji Apprentice',     'Master 10 kanji',                                'learning', '🔰', 150),
    ('kanji_50',          'Kanji Scholar',        'Master 50 kanji',                                'learning', '📜', 400),
    ('kanji_100',         'Kanji Sage',           'Master 100 kanji',                               'learning', '🧙', 1000),
    ('combo_10',          'Combo Starter',        'Get a 10-hit combo in battle',                   'combo',    '✨', 100),
    ('combo_25',          'Combo Expert',         'Get a 25-hit combo in battle',                   'combo',    '⚡', 300),
    ('combo_50',          'Combo God',            'Get a 50-hit combo in battle',                   'combo',    '🌟', 700),
    ('speed_demon',       'Speed Demon',          'Answer 10 questions in under 1 second each',     'general',  '⏱️', 250),
    ('daily_warrior',     'Daily Warrior',        'Complete 7 daily challenges',                    'general',  '📅', 300),
    ('all_chars',         'Collector',            'Unlock all 40 characters',                       'general',  '👥', 1000),
    ('level_10',          'Rising Star',          'Reach level 10',                                 'general',  '⭐', 200),
    ('level_25',          'Veteran',              'Reach level 25',                                 'general',  '🌟', 500),
    ('level_50',          'Legend',               'Reach level 50',                                 'general',  '👑', 1000),
    ('grammar_10',        'Grammar Student',      'Master 10 grammar patterns',                     'learning', '📝', 200),
    ('grammar_50',        'Grammar Master',       'Master 50 grammar patterns',                     'learning', '🎓', 600),
    ('total_xp_1000',     'XP Hoarder',           'Earn 1,000 total XP',                            'general',  '💰', 100),
    ('total_xp_10000',    'XP Millionaire',       'Earn 10,000 total XP',                           'general',  '💎', 500),
    ('battles_100',       'Battle Hardened',       'Complete 100 battles',                           'battle',   '🗡️', 400),
    ('accuracy_90',       'Sharpshooter',          'Maintain 90%+ overall accuracy after 100 quizzes','general',  '🎯', 350);
