package main

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"io/fs"
	"log"
	"math"
	"net"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"os/signal"
	"path/filepath"
	"regexp"
	"runtime"
	"sort"
	"strconv"
	"strings"
	"sync"
	"syscall"
	"time"
	"unicode/utf8"
)

// ============================================================================
// Schatetsu — Pure-Go HTTP + WebSocket + Private Per-User Vault Server
// ============================================================================

const sessionCookieName = "schatetsu_sid"

var usernamePattern = regexp.MustCompile(`^[a-zA-Z0-9][a-zA-Z0-9 _-]{1,22}[a-zA-Z0-9]$`)

func isValidPlayerName(raw string) bool {
	trimmed := strings.TrimSpace(raw)
	if !usernamePattern.MatchString(trimmed) {
		return false
	}
	low := strings.ToLower(trimmed)
	if low == "guest" || strings.HasPrefix(low, "guest_") || strings.HasPrefix(low, "guest-") ||
		low == "offline_private" || low == "local_anon" || low == "anon" || low == "anonymous" {
		return false
	}
	return true
}

type PlayerProfile struct {
	UserID        string    `json:"user_id,omitempty"`
	Name          string    `json:"name"`
	TotalXP       int       `json:"total_xp"`
	Level         int       `json:"level"`
	Wins          int       `json:"wins"`
	Losses        int       `json:"losses"`
	CurrentStreak int       `json:"current_streak"`
	MaxStreak     int       `json:"max_streak"`
	PreferredLang string    `json:"preferred_lang"`
	PrivacyMode   string    `json:"privacy_mode,omitempty"`
	UpdatedAt     time.Time `json:"updated_at"`
}

type SRSItem struct {
	Player        string    `json:"player"`
	ItemType      string    `json:"item_type"`
	ItemKey       string    `json:"item_key"`
	TimesSeen     int       `json:"times_seen"`
	TimesCorrect  int       `json:"times_correct"`
	AvgResponseMs int       `json:"avg_response_ms"`
	EaseFactor    float64   `json:"ease_factor"`
	IntervalDays  float64   `json:"interval_days"`
	Repetition    int       `json:"repetition"`
	NextReview    time.Time `json:"next_review"`
	LastSeen      time.Time `json:"last_seen"`
	Mastered      bool      `json:"mastered"`
}

type JLPTRecordEntry struct {
	Passed       bool `json:"passed"`
	BestScore    int  `json:"bestScore"`
	BestAccuracy int  `json:"bestAccuracy"`
	BestStreak   int  `json:"bestStreak"`
}

// UserVault isolates ALL progress, SRS items, campaign clears, and JLPT records for one user.
type UserVault struct {
	UserID                string                                `json:"user_id"`
	Profile               *PlayerProfile                        `json:"profile"`
	SRS                   map[string]*SRSItem                   `json:"srs"`
	CampaignCleared       map[int]bool                          `json:"campaign_cleared"`
	JLPTRecords           map[string]*JLPTRecordEntry           `json:"jlpt_records,omitempty"`
	CampaignClearedByLang map[string]map[int]bool               `json:"campaign_cleared_by_lang,omitempty"`
	JLPTRecordsByLang     map[string]map[string]*JLPTRecordEntry `json:"jlpt_records_by_lang,omitempty"`
	UpdatedAt             time.Time                             `json:"updated_at"`
}

type UserAccount struct {
	UserID       string    `json:"user_id"`
	Username     string    `json:"username"`
	PasswordHash string    `json:"password_hash,omitempty"`
	Salt         string    `json:"salt,omitempty"`
	CreatedAt    time.Time `json:"created_at"`
}

type SessionRecord struct {
	TokenHash string    `json:"token_hash"`
	UserID    string    `json:"user_id"`
	Username  string    `json:"username"`
	ExpiresAt time.Time `json:"expires_at"`
}

type AuthStore struct {
	Accounts map[string]*UserAccount   `json:"accounts"` // key: lowercase username
	Sessions map[string]*SessionRecord `json:"sessions"` // key: token_hash
}

type QuizResultRequest struct {
	Player     string `json:"player"`
	ItemType   string `json:"item_type"`
	ItemKey    string `json:"item_key"`
	Correct    bool   `json:"correct"`
	ResponseMs int    `json:"response_ms"`
}

type authRateEntry struct {
	failures    int
	lockedUntil time.Time
}

type AppServer struct {
	mu           sync.RWMutex
	auth         AuthStore
	vaults       map[string]*UserVault // key: user_id (strictly isolated)
	authAttempts map[string]*authRateEntry
	usersDir     string
	authPath     string
	rootDir      string
	hub          *Hub

	ttsMu      sync.RWMutex
	ttsCache   map[string][]byte
	ttsOrder   []string
	ttsFetchFn func(ctx context.Context, tl, text string) ([]byte, error)
}

func normalizeStudyLang(raw string) string {
	switch strings.ToLower(strings.TrimSpace(raw)) {
	case "ja", "ko", "zh", "en", "id", "de", "nl", "ar", "fr":
		return strings.ToLower(strings.TrimSpace(raw))
	default:
		return "ja"
	}
}

func decodeJSONBody(w http.ResponseWriter, r *http.Request, dst interface{}) error {
	r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
	return json.NewDecoder(r.Body).Decode(dst)
}

func NewAppServer(rootDir, storePath string) *AppServer {
	hub := NewHub()
	go hub.Run()

	dbDir := filepath.Dir(storePath)
	if dbDir == "" || dbDir == "." {
		dbDir = filepath.Join(rootDir, "db")
	}

	srv := &AppServer{
		auth: AuthStore{
			Accounts: make(map[string]*UserAccount),
			Sessions: make(map[string]*SessionRecord),
		},
		vaults:       make(map[string]*UserVault),
		authAttempts: make(map[string]*authRateEntry),
		usersDir:     filepath.Join(dbDir, "users"),
		authPath:     filepath.Join(dbDir, "auth_accounts.json"),
		rootDir:      rootDir,
		hub:          hub,
		ttsCache:     make(map[string][]byte),
	}
	httpClient := &http.Client{Timeout: 6 * time.Second}
	srv.ttsFetchFn = func(ctx context.Context, tl, text string) ([]byte, error) {
		ttsURL := fmt.Sprintf(
			"https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=%s&q=%s",
			url.QueryEscape(tl),
			url.QueryEscape(text),
		)
		req, err := http.NewRequestWithContext(ctx, http.MethodGet, ttsURL, nil)
		if err != nil {
			return nil, err
		}
		req.Header.Set("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36")
		req.Header.Set("Referer", "https://translate.google.com/")
		resp, err := httpClient.Do(req)
		if err != nil {
			return nil, err
		}
		defer resp.Body.Close()
		if resp.StatusCode != http.StatusOK {
			return nil, fmt.Errorf("upstream status %d", resp.StatusCode)
		}
		body, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
		if err != nil {
			return nil, err
		}
		if len(body) < 128 {
			return nil, fmt.Errorf("empty tts payload")
		}
		return body, nil
	}
	srv.loadAuth()
	return srv
}

func (s *AppServer) readDataFile(name string) ([]byte, error) {
	diskPath := filepath.Join(s.rootDir, "data", name)
	if raw, err := os.ReadFile(diskPath); err == nil {
		return raw, nil
	}
	_, dataFS, ok := embeddedWebDataFS()
	if ok && dataFS != nil {
		return fs.ReadFile(dataFS, name)
	}
	return nil, os.ErrNotExist
}

func randomHex(nBytes int) string {
	b := make([]byte, nBytes)
	if _, err := rand.Read(b); err != nil {
		now := time.Now().UnixNano()
		return strconv.FormatInt(now, 16)
	}
	return hex.EncodeToString(b)
}

func hashToken(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}

func hashPassword(password, salt string) string {
	data := []byte(salt + ":" + password)
	sum := sha256.Sum256(data)
	for i := 0; i < 10000; i++ {
		next := make([]byte, len(sum)+len(salt))
		copy(next, sum[:])
		copy(next[len(sum):], salt)
		sum = sha256.Sum256(next)
	}
	return hex.EncodeToString(sum[:])
}

func safeUserID(raw string) string {
	var b strings.Builder
	for _, r := range strings.ToLower(strings.TrimSpace(raw)) {
		if (r >= 'a' && r <= 'z') || (r >= '0' && r <= '9') || r == '_' || r == '-' {
			b.WriteRune(r)
		}
	}
	res := b.String()
	if res == "" {
		return "u_" + randomHex(6)
	}
	return res
}

func (s *AppServer) loadAuth() {
	data, err := os.ReadFile(s.authPath)
	if err != nil {
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	_ = json.Unmarshal(data, &s.auth)
	if s.auth.Accounts == nil {
		s.auth.Accounts = make(map[string]*UserAccount)
	}
	for k, acc := range s.auth.Accounts {
		if acc == nil || !isValidPlayerName(acc.Username) {
			delete(s.auth.Accounts, k)
		}
	}
	for k, sess := range s.auth.Sessions {
		if sess == nil || !isValidPlayerName(sess.Username) || time.Now().After(sess.ExpiresAt) {
			delete(s.auth.Sessions, k)
		}
	}
}

func (s *AppServer) saveAuth() {
	s.mu.RLock()
	data, err := json.MarshalIndent(s.auth, "", "  ")
	s.mu.RUnlock()
	if err != nil {
		return
	}
	_ = os.MkdirAll(filepath.Dir(s.authPath), 0o700)
	_ = os.WriteFile(s.authPath, data, 0o600)
}

func (s *AppServer) vaultFilePath(userID string) string {
	return filepath.Join(s.usersDir, safeUserID(userID)+".json")
}

// loadOrInitVaultLocked loads ONLY this user's private vault. Caller must hold s.mu lock.
func (s *AppServer) loadOrInitVaultLocked(userID, username string) *UserVault {
	if v, ok := s.vaults[userID]; ok {
		return v
	}

	path := s.vaultFilePath(userID)
	if raw, err := os.ReadFile(path); err == nil {
		var v UserVault
		if json.Unmarshal(raw, &v) == nil {
			if v.Profile == nil {
				v.Profile = &PlayerProfile{UserID: userID, Name: username, Level: 1, PreferredLang: "id", PrivacyMode: "private"}
			}
			if v.SRS == nil {
				v.SRS = make(map[string]*SRSItem)
			}
			if v.CampaignCleared == nil {
				v.CampaignCleared = make(map[int]bool)
			}
			if v.JLPTRecords == nil {
				v.JLPTRecords = make(map[string]*JLPTRecordEntry)
			}
			if v.CampaignClearedByLang == nil {
				v.CampaignClearedByLang = make(map[string]map[int]bool)
			}
			if v.JLPTRecordsByLang == nil {
				v.JLPTRecordsByLang = make(map[string]map[string]*JLPTRecordEntry)
			}
			s.vaults[userID] = &v
			return &v
		}
	}

	v := &UserVault{
		UserID: userID,
		Profile: &PlayerProfile{
			UserID:        userID,
			Name:          username,
			Level:         1,
			PreferredLang: "id",
			PrivacyMode:   "private",
			UpdatedAt:     time.Now(),
		},
		SRS:                   make(map[string]*SRSItem),
		CampaignCleared:       make(map[int]bool),
		JLPTRecords:           make(map[string]*JLPTRecordEntry),
		CampaignClearedByLang: make(map[string]map[int]bool),
		JLPTRecordsByLang:     make(map[string]map[string]*JLPTRecordEntry),
		UpdatedAt:             time.Now(),
	}
	s.vaults[userID] = v
	return v
}

func (s *AppServer) saveVault(userID string) {
	s.mu.RLock()
	v, ok := s.vaults[userID]
	if !ok {
		s.mu.RUnlock()
		return
	}
	data, err := json.MarshalIndent(v, "", "  ")
	s.mu.RUnlock()
	if err != nil {
		return
	}
	_ = os.MkdirAll(s.usersDir, 0o700)
	_ = os.WriteFile(s.vaultFilePath(userID), data, 0o600)
}

// issueSessionLocked creates a cryptographic session token bound ONLY to one user.
func (s *AppServer) issueSessionLocked(acc *UserAccount, rememberMe bool) (string, *SessionRecord) {
	rawToken := randomHex(32)
	ttl := 24 * time.Hour
	if rememberMe {
		ttl = 30 * 24 * time.Hour
	}
	rec := &SessionRecord{
		TokenHash: hashToken(rawToken),
		UserID:    acc.UserID,
		Username:  acc.Username,
		ExpiresAt: time.Now().Add(ttl),
	}
	s.auth.Sessions[rec.TokenHash] = rec
	return rawToken, rec
}

func setSessionCookie(w http.ResponseWriter, token string, maxAgeSecs int) {
	cookie := &http.Cookie{
		Name:     sessionCookieName,
		Value:    token,
		Path:     "/",
		HttpOnly: true,
		SameSite: http.SameSiteStrictMode,
	}
	if maxAgeSecs != 0 {
		cookie.MaxAge = maxAgeSecs
	}
	http.SetCookie(w, cookie)
}

func extractToken(r *http.Request) string {
	authHdr := strings.TrimSpace(r.Header.Get("Authorization"))
	if len(authHdr) > 7 && strings.EqualFold(authHdr[:7], "Bearer ") {
		tok := strings.TrimSpace(authHdr[7:])
		if tok != "" {
			return tok
		}
	}
	if c, err := r.Cookie(sessionCookieName); err == nil && strings.TrimSpace(c.Value) != "" {
		return strings.TrimSpace(c.Value)
	}
	return ""
}

func (s *AppServer) authenticate(r *http.Request) (*SessionRecord, bool) {
	rawToken := extractToken(r)
	if rawToken == "" {
		return nil, false
	}
	th := hashToken(rawToken)
	s.mu.RLock()
	rec, ok := s.auth.Sessions[th]
	s.mu.RUnlock()
	if !ok || time.Now().After(rec.ExpiresAt) || !isValidPlayerName(rec.Username) {
		return nil, false
	}
	return rec, true
}

func matchesSessionOwner(sess *SessionRecord, target string) bool {
	t := strings.TrimSpace(target)
	if t == "" {
		return true
	}
	return strings.EqualFold(t, sess.Username) || strings.EqualFold(t, sess.UserID) || strings.EqualFold(safeUserID(t), safeUserID(sess.Username))
}

// ApplySM2 updates SM-2 spaced repetition intervals and ease factor.
func ApplySM2(item *SRSItem, correct bool, responseMs int, now time.Time) {
	prevSeen := item.TimesSeen
	item.TimesSeen++
	if prevSeen == 0 {
		item.AvgResponseMs = responseMs
	} else {
		item.AvgResponseMs = (item.AvgResponseMs*prevSeen + responseMs) / item.TimesSeen
	}
	item.LastSeen = now

	if item.EaseFactor == 0 {
		item.EaseFactor = 2.5
	}

	quality := 1.0
	if correct {
		item.TimesCorrect++
		switch {
		case responseMs < 3000:
			quality = 5.0
		case responseMs < 5500:
			quality = 4.0
		default:
			quality = 3.0
		}
		item.Repetition++
		switch item.Repetition {
		case 1:
			item.IntervalDays = 1
		case 2:
			item.IntervalDays = 6
		default:
			item.IntervalDays = math.Round(item.IntervalDays * item.EaseFactor)
		}
		item.NextReview = now.Add(time.Duration(item.IntervalDays*24) * time.Hour)
		if item.Repetition >= 3 && item.TimesCorrect >= 3 {
			item.Mastered = true
		}
	} else {
		item.Repetition = 0
		item.IntervalDays = 0
		item.Mastered = false
		item.NextReview = now.Add(2 * time.Minute)
	}

	ef := item.EaseFactor + (0.1 - (5.0-quality)*(0.08+(5.0-quality)*0.02))
	if ef < 1.3 {
		ef = 1.3
	}
	item.EaseFactor = math.Round(ef*100) / 100
}

func (s *AppServer) Routes() http.Handler {
	mux := http.NewServeMux()

	webDir := filepath.Join(s.rootDir, "web")
	dataDir := filepath.Join(s.rootDir, "data")

	// Auth & Private Session Isolation routes (strict named accounts only — no guest mode)
	mux.HandleFunc("/api/auth/register", s.handleAuthRegister)
	mux.HandleFunc("/api/auth/login", s.handleAuthLogin)
	mux.HandleFunc("/api/auth/logout", s.handleAuthLogout)
	mux.HandleFunc("/api/auth/me", s.handleAuthMe)
	mux.HandleFunc("/api/auth/change-pin", s.handleAuthChangePin)

	// Strictly Isolated Private User Progress API routes
	mux.HandleFunc("/api/health", s.handleHealth)
	mux.HandleFunc("/api/progress", s.handleProgress)
	mux.HandleFunc("/api/progress/", s.handleProgress)
	mux.HandleFunc("/api/quiz-result", s.handleQuizResult)
	mux.HandleFunc("/api/leaderboard", s.handleLeaderboard)
	mux.HandleFunc("/api/stats", s.handleStats)
	mux.HandleFunc("/api/stats/", s.handleStats)
	mux.HandleFunc("/api/srs", s.handleSRS)
	mux.HandleFunc("/api/srs/", s.handleSRS)
	mux.HandleFunc("/api/jlpt-records", s.handleJLPTRecords)
	mux.HandleFunc("/api/campaign/clear", s.handleCampaignClear)
	mux.HandleFunc("/api/campaign", s.handleCampaign)

	// Shared Curriculum & Room routes
	mux.HandleFunc("/api/textbooks", s.handleTextbooks)
	mux.HandleFunc("/api/jlpt", s.handleJLPT)
	mux.HandleFunc("/api/rooms", s.handleRooms)
	mux.HandleFunc("/api/tts", s.handleTTS)

	// WebSocket route
	mux.HandleFunc("/ws", s.hub.HandleWebSocket)

	webFS, dataFS, isPortable := embeddedWebDataFS()
	_, diskWebErr := os.Stat(filepath.Join(webDir, "index.html"))
	_, diskDataErr := os.Stat(dataDir)

	// Data JSON directory (prefer disk when present, fallback to embedded FS for portable single-file EXE)
	if diskDataErr == nil || !isPortable {
		mux.Handle("/data/", http.StripPrefix("/data/", http.FileServer(http.Dir(dataDir))))
	} else {
		mux.Handle("/data/", http.StripPrefix("/data/", http.FileServer(http.FS(dataFS))))
	}

	// Static assets + root index.html
	if diskWebErr == nil || !isPortable {
		fileServer := http.FileServer(http.Dir(webDir))
		mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
			if r.URL.Path == "/" {
				http.ServeFile(w, r, filepath.Join(webDir, "index.html"))
				return
			}
			fileServer.ServeHTTP(w, r)
		})
	} else {
		fileServer := http.FileServer(http.FS(webFS))
		mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
			if r.URL.Path == "/" {
				raw, err := fs.ReadFile(webFS, "index.html")
				if err != nil {
					http.NotFound(w, r)
					return
				}
				w.Header().Set("Content-Type", "text/html; charset=utf-8")
				_, _ = w.Write(raw)
				return
			}
			fileServer.ServeHTTP(w, r)
		})
	}

	return withCORS(mux)
}

func isAllowedLocalOrigin(origin string) bool {
	if origin == "" {
		return false
	}
	u, err := url.Parse(origin)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") {
		return false
	}
	host := u.Hostname()
	return host == "localhost" || host == "127.0.0.1" || host == "::1"
}

func withCORS(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("X-Frame-Options", "SAMEORIGIN")
		w.Header().Set("Referrer-Policy", "same-origin")
		origin := r.Header.Get("Origin")
		if isAllowedLocalOrigin(origin) {
			w.Header().Set("Access-Control-Allow-Origin", origin)
			w.Header().Set("Access-Control-Allow-Credentials", "true")
			w.Header().Set("Vary", "Origin")
		}
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")
		if r.Method == http.MethodOptions {
			if origin != "" && !isAllowedLocalOrigin(origin) {
				w.WriteHeader(http.StatusForbidden)
				return
			}
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func writeJSON(w http.ResponseWriter, status int, payload interface{}) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}

func normalizeTTSLang(raw string) string {
	low := strings.ToLower(strings.TrimSpace(raw))
	if low == "" {
		return "ja"
	}
	base := strings.SplitN(strings.ReplaceAll(low, "_", "-"), "-", 2)[0]
	switch base {
	case "ja", "jp":
		return "ja"
	case "id":
		return "id"
	case "en":
		return "en"
	case "ko", "kr":
		return "ko"
	case "zh", "cn":
		return "zh-CN"
	case "de":
		return "de"
	case "nl":
		return "nl"
	case "ar":
		return "ar"
	case "fr":
		return "fr"
	default:
		return "ja"
	}
}

func (s *AppServer) handleTTS(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "GET required"})
		return
	}
	text := strings.TrimSpace(r.URL.Query().Get("text"))
	if text == "" {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "text query parameter required"})
		return
	}
	runes := []rune(text)
	if len(runes) > 320 {
		text = string(runes[:320])
	}
	if !utf8.ValidString(text) {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid utf-8 text"})
		return
	}
	tl := normalizeTTSLang(r.URL.Query().Get("lang"))
	cacheKey := tl + "|" + text

	s.ttsMu.RLock()
	cached, ok := s.ttsCache[cacheKey]
	s.ttsMu.RUnlock()

	if !ok {
		if s.ttsFetchFn == nil {
			http.Error(w, "tts unavailable", http.StatusServiceUnavailable)
			return
		}
		audioBytes, err := s.ttsFetchFn(r.Context(), tl, text)
		if err != nil {
			http.Error(w, "tts synthesis unavailable", http.StatusServiceUnavailable)
			return
		}
		s.ttsMu.Lock()
		if existing, found := s.ttsCache[cacheKey]; found {
			cached = existing
		} else {
			if len(s.ttsOrder) >= 512 {
				evict := s.ttsOrder[0]
				s.ttsOrder = s.ttsOrder[1:]
				delete(s.ttsCache, evict)
			}
			s.ttsCache[cacheKey] = audioBytes
			s.ttsOrder = append(s.ttsOrder, cacheKey)
			cached = audioBytes
		}
		s.ttsMu.Unlock()
	}

	w.Header().Set("Content-Type", "audio/mpeg")
	w.Header().Set("Cache-Control", "public, max-age=86400")
	w.Header().Set("X-TTS-Lang", tl)
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(cached)
}

func (s *AppServer) handleHealth(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, map[string]interface{}{
		"status":         "ok",
		"service":        "schatetsu",
		"user_isolation": "strict_private_vault",
		"clients":        s.hub.ClientCount(),
	})
}

// ============================================================================
// Authentication Handlers (Strict Private Named Accounts — No Guest Mode)
// ============================================================================

func (s *AppServer) handleAuthRegister(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "POST required"})
		return
	}
	var req struct {
		Username   string `json:"username"`
		Password   string `json:"password"`
		RememberMe *bool  `json:"remember_me"`
	}
	if err := decodeJSONBody(w, r, &req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid json"})
		return
	}

	username := strings.Join(strings.Fields(strings.TrimSpace(req.Username)), " ")
	if !isValidPlayerName(username) {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "nama wajib 3-24 karakter valid (huruf/angka, bukan guest)"})
		return
	}
	if len(req.Password) < 4 {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "password must be at least 4 characters"})
		return
	}

	rememberMe := req.RememberMe == nil || *req.RememberMe
	key := strings.ToLower(username)
	salt := randomHex(16)
	pwHash := hashPassword(req.Password, salt)

	s.mu.Lock()
	if _, exists := s.auth.Accounts[key]; exists {
		s.mu.Unlock()
		writeJSON(w, http.StatusConflict, map[string]string{"error": "username already exists"})
		return
	}

	userID := "usr_" + safeUserID(username) + "_" + randomHex(4)
	acc := &UserAccount{
		UserID:       userID,
		Username:     username,
		PasswordHash: pwHash,
		Salt:         salt,
		CreatedAt:    time.Now(),
	}
	s.auth.Accounts[key] = acc
	token, rec := s.issueSessionLocked(acc, rememberMe)
	s.loadOrInitVaultLocked(acc.UserID, acc.Username)
	s.mu.Unlock()

	s.saveAuth()
	s.saveVault(acc.UserID)
	cookieAge := 0
	if rememberMe {
		cookieAge = 30 * 86400
	}
	setSessionCookie(w, token, cookieAge)

	writeJSON(w, http.StatusOK, map[string]interface{}{
		"token":       token,
		"user_id":     rec.UserID,
		"username":    rec.Username,
		"remember_me": rememberMe,
		"expires_at":  rec.ExpiresAt,
	})
}

func clientRateKey(r *http.Request, usernameKey string) string {
	ip, _, err := net.SplitHostPort(strings.TrimSpace(r.RemoteAddr))
	if err != nil || ip == "" {
		ip = strings.TrimSpace(r.RemoteAddr)
	}
	return ip + "|" + usernameKey
}

func (s *AppServer) handleAuthLogin(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "POST required"})
		return
	}
	var req struct {
		Username   string `json:"username"`
		Password   string `json:"password"`
		RememberMe *bool  `json:"remember_me"`
	}
	if err := decodeJSONBody(w, r, &req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid json"})
		return
	}

	rememberMe := req.RememberMe == nil || *req.RememberMe
	key := strings.ToLower(strings.Join(strings.Fields(strings.TrimSpace(req.Username)), " "))
	rateKey := clientRateKey(r, key)

	s.mu.RLock()
	rl := s.authAttempts[rateKey]
	if rl != nil && time.Now().Before(rl.lockedUntil) {
		s.mu.RUnlock()
		writeJSON(w, http.StatusTooManyRequests, map[string]string{"error": "too many failed attempts, please wait 60s"})
		return
	}
	acc, exists := s.auth.Accounts[key]
	s.mu.RUnlock()

	if !exists || !isValidPlayerName(acc.Username) {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "invalid username or password"})
		return
	}

	candidate := hashPassword(req.Password, acc.Salt)
	if subtle.ConstantTimeCompare([]byte(candidate), []byte(acc.PasswordHash)) != 1 {
		s.mu.Lock()
		entry := s.authAttempts[rateKey]
		if entry == nil {
			entry = &authRateEntry{}
			s.authAttempts[rateKey] = entry
		}
		entry.failures++
		if entry.failures >= 5 {
			entry.lockedUntil = time.Now().Add(60 * time.Second)
			entry.failures = 0
		}
		s.mu.Unlock()
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "invalid username or password"})
		return
	}

	s.mu.Lock()
	delete(s.authAttempts, rateKey)
	token, rec := s.issueSessionLocked(acc, rememberMe)
	s.loadOrInitVaultLocked(acc.UserID, acc.Username)
	s.mu.Unlock()

	s.saveAuth()
	cookieAge := 0
	if rememberMe {
		cookieAge = 30 * 86400
	}
	setSessionCookie(w, token, cookieAge)

	writeJSON(w, http.StatusOK, map[string]interface{}{
		"token":       token,
		"user_id":     rec.UserID,
		"username":    rec.Username,
		"remember_me": rememberMe,
		"expires_at":  rec.ExpiresAt,
	})
}

func (s *AppServer) handleAuthLogout(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "POST required"})
		return
	}
	rawToken := extractToken(r)
	if rawToken != "" {
		th := hashToken(rawToken)
		s.mu.Lock()
		delete(s.auth.Sessions, th)
		s.mu.Unlock()
		s.saveAuth()
	}
	setSessionCookie(w, "", -1)
	writeJSON(w, http.StatusOK, map[string]string{"status": "logged_out"})
}

func (s *AppServer) handleAuthMe(w http.ResponseWriter, r *http.Request) {
	sess, ok := s.authenticate(r)
	if !ok {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "authentication required"})
		return
	}
	writeJSON(w, http.StatusOK, map[string]interface{}{
		"user_id":    sess.UserID,
		"username":   sess.Username,
		"expires_at": sess.ExpiresAt,
	})
}

func (s *AppServer) handleAuthChangePin(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "POST required"})
		return
	}
	sess, ok := s.authenticate(r)
	if !ok {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "authentication required"})
		return
	}
	var req struct {
		CurrentPassword string `json:"current_password"`
		NewPassword     string `json:"new_password"`
	}
	if err := decodeJSONBody(w, r, &req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid json"})
		return
	}
	if len(req.NewPassword) < 4 || len(req.NewPassword) > 64 {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "new PIN/password must be 4-64 characters"})
		return
	}

	key := strings.ToLower(sess.Username)
	s.mu.Lock()
	acc, exists := s.auth.Accounts[key]
	if !exists {
		s.mu.Unlock()
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "account not found"})
		return
	}
	curHash := hashPassword(req.CurrentPassword, acc.Salt)
	if subtle.ConstantTimeCompare([]byte(curHash), []byte(acc.PasswordHash)) != 1 {
		s.mu.Unlock()
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "current PIN/password incorrect"})
		return
	}
	newSalt := randomHex(16)
	acc.Salt = newSalt
	acc.PasswordHash = hashPassword(req.NewPassword, newSalt)
	s.mu.Unlock()
	s.saveAuth()
	writeJSON(w, http.StatusOK, map[string]string{"status": "pin_updated"})
}

// ============================================================================
// Private Per-User Progress, SRS, Stats, Campaign & JLPT Endpoints
// ============================================================================

func (s *AppServer) handleProgress(w http.ResponseWriter, r *http.Request) {
	sess, ok := s.authenticate(r)
	if !ok {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "authentication required"})
		return
	}

	pathTail := strings.TrimPrefix(r.URL.Path, "/api/progress")
	pathTail = strings.TrimPrefix(pathTail, "/")
	targetPlayer := strings.TrimSpace(strings.Split(pathTail, "/")[0])
	if targetPlayer != "" && !matchesSessionOwner(sess, targetPlayer) {
		writeJSON(w, http.StatusForbidden, map[string]string{"error": "forbidden: cross-user progress access denied"})
		return
	}

	if r.Method == http.MethodGet {
		s.mu.Lock()
		vault := s.loadOrInitVaultLocked(sess.UserID, sess.Username)
		prof := *vault.Profile
		s.mu.Unlock()
		writeJSON(w, http.StatusOK, prof)
		return
	}

	if r.Method == http.MethodPost {
		var body PlayerProfile
		if err := decodeJSONBody(w, r, &body); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid json"})
			return
		}
		if body.Name != "" && !matchesSessionOwner(sess, body.Name) {
			writeJSON(w, http.StatusForbidden, map[string]string{"error": "forbidden: cannot overwrite another user's profile"})
			return
		}

		body.UserID = sess.UserID
		body.Name = sess.Username
		body.PrivacyMode = "private"
		if body.Level < 1 {
			body.Level = 1
		}
		if body.PreferredLang == "" {
			body.PreferredLang = "id"
		}
		body.UpdatedAt = time.Now()

		s.mu.Lock()
		vault := s.loadOrInitVaultLocked(sess.UserID, sess.Username)
		vault.Profile = &body
		vault.UpdatedAt = body.UpdatedAt
		s.mu.Unlock()
		s.saveVault(sess.UserID)

		writeJSON(w, http.StatusOK, body)
		return
	}

	writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
}

func (s *AppServer) handleQuizResult(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "POST required"})
		return
	}
	sess, ok := s.authenticate(r)
	if !ok {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "authentication required"})
		return
	}

	var req QuizResultRequest
	if err := decodeJSONBody(w, r, &req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid json"})
		return
	}
	if req.Player != "" && !matchesSessionOwner(sess, req.Player) {
		writeJSON(w, http.StatusForbidden, map[string]string{"error": "forbidden: cross-user quiz submission denied"})
		return
	}
	if req.ItemType == "" || req.ItemKey == "" {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "item_type and item_key required"})
		return
	}
	if req.ResponseMs < 50 {
		req.ResponseMs = 50
	} else if req.ResponseMs > 120000 {
		req.ResponseMs = 120000
	}

	now := time.Now()
	s.mu.Lock()
	vault := s.loadOrInitVaultLocked(sess.UserID, sess.Username)
	key := req.ItemType + "|" + req.ItemKey
	item, exists := vault.SRS[key]
	if !exists {
		item = &SRSItem{
			Player:     sess.Username,
			ItemType:   req.ItemType,
			ItemKey:    req.ItemKey,
			EaseFactor: 2.5,
		}
		vault.SRS[key] = item
	}
	ApplySM2(item, req.Correct, req.ResponseMs, now)

	prof := vault.Profile
	if req.Correct {
		prof.TotalXP += 15
		prof.CurrentStreak++
		if prof.CurrentStreak > prof.MaxStreak {
			prof.MaxStreak = prof.CurrentStreak
		}
		prof.Level = (prof.TotalXP / 100) + 1
	} else {
		prof.CurrentStreak = 0
	}
	prof.UpdatedAt = now
	vault.UpdatedAt = now
	itemCopy := *item
	s.mu.Unlock()
	s.saveVault(sess.UserID)

	writeJSON(w, http.StatusOK, itemCopy)
}

// handleLeaderboard strictly preserves user privacy: NEVER leaks other users' XP, rank, or progress.
func (s *AppServer) handleLeaderboard(w http.ResponseWriter, r *http.Request) {
	sess, ok := s.authenticate(r)
	if !ok {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "authentication required"})
		return
	}

	s.mu.Lock()
	vault := s.loadOrInitVaultLocked(sess.UserID, sess.Username)
	prof := *vault.Profile
	s.mu.Unlock()

	writeJSON(w, http.StatusOK, map[string]interface{}{
		"privacy_mode": "private_isolated",
		"leaderboard":  []*PlayerProfile{&prof},
	})
}

func (s *AppServer) handleStats(w http.ResponseWriter, r *http.Request) {
	sess, ok := s.authenticate(r)
	if !ok {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "authentication required"})
		return
	}

	pathTail := strings.TrimPrefix(r.URL.Path, "/api/stats")
	pathTail = strings.TrimPrefix(pathTail, "/")
	targetPlayer := strings.TrimSpace(strings.Split(pathTail, "/")[0])
	if targetPlayer != "" && !matchesSessionOwner(sess, targetPlayer) {
		writeJSON(w, http.StatusForbidden, map[string]string{"error": "forbidden: cross-user stats access denied"})
		return
	}

	s.mu.Lock()
	vault := s.loadOrInitVaultLocked(sess.UserID, sess.Username)

	categories := map[string]map[string]int{
		"hiragana":   {"seen": 0, "correct": 0, "mastered": 0},
		"katakana":   {"seen": 0, "correct": 0, "mastered": 0},
		"vocabulary": {"seen": 0, "correct": 0, "mastered": 0},
		"kanji":      {"seen": 0, "correct": 0, "mastered": 0},
		"grammar":    {"seen": 0, "correct": 0, "mastered": 0},
	}

	totalSeen, totalCorrect, totalMastered := 0, 0, 0
	for _, item := range vault.SRS {
		totalSeen += item.TimesSeen
		totalCorrect += item.TimesCorrect
		if item.Mastered {
			totalMastered++
		}
		if cat, ok := categories[item.ItemType]; ok {
			cat["seen"] += item.TimesSeen
			cat["correct"] += item.TimesCorrect
			if item.Mastered {
				cat["mastered"]++
			}
		}
	}
	s.mu.Unlock()

	accuracy := 0
	if totalSeen > 0 {
		accuracy = (totalCorrect * 100) / totalSeen
	}

	writeJSON(w, http.StatusOK, map[string]interface{}{
		"player":         sess.Username,
		"privacy_mode":   "private",
		"total_seen":     totalSeen,
		"total_correct":  totalCorrect,
		"total_mastered": totalMastered,
		"accuracy_pct":   accuracy,
		"categories":     categories,
	})
}

func (s *AppServer) handleSRS(w http.ResponseWriter, r *http.Request) {
	sess, ok := s.authenticate(r)
	if !ok {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "authentication required"})
		return
	}

	pathTail := strings.TrimPrefix(r.URL.Path, "/api/srs")
	pathTail = strings.TrimPrefix(pathTail, "/")
	targetPlayer := strings.TrimSpace(strings.Split(pathTail, "/")[0])
	if targetPlayer != "" && !matchesSessionOwner(sess, targetPlayer) {
		writeJSON(w, http.StatusForbidden, map[string]string{"error": "forbidden: cross-user srs access denied"})
		return
	}

	s.mu.Lock()
	vault := s.loadOrInitVaultLocked(sess.UserID, sess.Username)
	items := make([]*SRSItem, 0, len(vault.SRS))
	for _, item := range vault.SRS {
		copyItem := *item
		items = append(items, &copyItem)
	}
	s.mu.Unlock()

	sort.Slice(items, func(i, j int) bool {
		return items[i].NextReview.Before(items[j].NextReview)
	})
	if len(items) > 25 {
		items = items[:25]
	}
	writeJSON(w, http.StatusOK, map[string]interface{}{
		"player":       sess.Username,
		"privacy_mode": "private",
		"queue":        items,
	})
}

func (s *AppServer) handleJLPTRecords(w http.ResponseWriter, r *http.Request) {
	sess, ok := s.authenticate(r)
	if !ok {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "authentication required"})
		return
	}
	studyLang := normalizeStudyLang(r.URL.Query().Get("lang"))

	if r.Method == http.MethodGet {
		s.mu.Lock()
		vault := s.loadOrInitVaultLocked(sess.UserID, sess.Username)
		src := vault.JLPTRecords
		if studyLang != "ja" {
			src = vault.JLPTRecordsByLang[studyLang]
		}
		records := make(map[string]*JLPTRecordEntry, len(src))
		for k, v := range src {
			cp := *v
			records[k] = &cp
		}
		s.mu.Unlock()
		writeJSON(w, http.StatusOK, map[string]interface{}{"lang": studyLang, "records": records})
		return
	}

	if r.Method == http.MethodPost {
		var req struct {
			Lang    string                      `json:"lang"`
			Records map[string]*JLPTRecordEntry `json:"records"`
		}
		if err := decodeJSONBody(w, r, &req); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid json"})
			return
		}
		if req.Lang != "" {
			studyLang = normalizeStudyLang(req.Lang)
		}
		s.mu.Lock()
		vault := s.loadOrInitVaultLocked(sess.UserID, sess.Username)
		if vault.JLPTRecords == nil {
			vault.JLPTRecords = make(map[string]*JLPTRecordEntry)
		}
		if vault.JLPTRecordsByLang == nil {
			vault.JLPTRecordsByLang = make(map[string]map[string]*JLPTRecordEntry)
		}
		targetMap := vault.JLPTRecords
		if studyLang != "ja" {
			if vault.JLPTRecordsByLang[studyLang] == nil {
				vault.JLPTRecordsByLang[studyLang] = make(map[string]*JLPTRecordEntry)
			}
			targetMap = vault.JLPTRecordsByLang[studyLang]
		}
		for tier, rec := range req.Records {
			if rec == nil {
				continue
			}
			existing := targetMap[tier]
			if existing == nil {
				cp := *rec
				targetMap[tier] = &cp
			} else {
				existing.Passed = existing.Passed || rec.Passed
				if rec.BestScore > existing.BestScore {
					existing.BestScore = rec.BestScore
				}
				if rec.BestAccuracy > existing.BestAccuracy {
					existing.BestAccuracy = rec.BestAccuracy
				}
				if rec.BestStreak > existing.BestStreak {
					existing.BestStreak = rec.BestStreak
				}
			}
		}
		vault.UpdatedAt = time.Now()
		s.mu.Unlock()
		s.saveVault(sess.UserID)
		writeJSON(w, http.StatusOK, map[string]interface{}{"status": "saved", "lang": studyLang})
		return
	}

	writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
}

func (s *AppServer) handleRooms(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, map[string]interface{}{"rooms": s.hub.ListRooms()})
}

func (s *AppServer) handleTextbooks(w http.ResponseWriter, r *http.Request) {
	raw, err := s.readDataFile("textbooks.json")
	if err != nil {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "textbooks database not found"})
		return
	}
	var books []map[string]interface{}
	if err := json.Unmarshal(raw, &books); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "invalid textbooks json"})
		return
	}
	levelParam := strings.TrimSpace(r.URL.Query().Get("level"))
	if levelParam != "" {
		wantLevel, err := strconv.Atoi(levelParam)
		if err == nil {
			filtered := make([]map[string]interface{}, 0)
			for _, b := range books {
				if lv, ok := b["level"].(float64); ok && int(lv) == wantLevel {
					filtered = append(filtered, b)
				}
			}
			books = filtered
		}
	}
	writeJSON(w, http.StatusOK, map[string]interface{}{"count": len(books), "textbooks": books})
}

func (s *AppServer) handleJLPT(w http.ResponseWriter, r *http.Request) {
	raw, err := s.readDataFile("jlpt_levels.json")
	if err != nil {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "jlpt database not found"})
		return
	}
	var levels []map[string]interface{}
	if err := json.Unmarshal(raw, &levels); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "invalid jlpt json"})
		return
	}
	tierParam := strings.ToUpper(strings.TrimSpace(r.URL.Query().Get("tier")))
	if tierParam != "" {
		filtered := make([]map[string]interface{}, 0)
		for _, lv := range levels {
			if t, ok := lv["tier"].(string); ok && strings.EqualFold(t, tierParam) {
				filtered = append(filtered, lv)
			}
		}
		levels = filtered
	}
	writeJSON(w, http.StatusOK, map[string]interface{}{"count": len(levels), "levels": levels})
}

func (s *AppServer) handleCampaign(w http.ResponseWriter, r *http.Request) {
	sess, ok := s.authenticate(r)
	if !ok {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "authentication required"})
		return
	}

	targetPlayer := strings.TrimSpace(r.URL.Query().Get("player"))
	if targetPlayer != "" && !matchesSessionOwner(sess, targetPlayer) {
		writeJSON(w, http.StatusForbidden, map[string]string{"error": "forbidden: cross-user campaign access denied"})
		return
	}

	raw, err := s.readDataFile("campaign_levels.json")
	if err != nil {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "campaign database not found"})
		return
	}
	var allLevels []map[string]interface{}
	if err := json.Unmarshal(raw, &allLevels); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "invalid campaign json"})
		return
	}

	studyLang := normalizeStudyLang(r.URL.Query().Get("lang"))

	s.mu.Lock()
	vault := s.loadOrInitVaultLocked(sess.UserID, sess.Username)
	clearedMap := vault.CampaignCleared
	if studyLang != "ja" {
		clearedMap = vault.CampaignClearedByLang[studyLang]
	}
	clearedList := make([]int, 0, len(clearedMap))
	maxCleared := 0
	for lv, cleared := range clearedMap {
		if cleared {
			clearedList = append(clearedList, lv)
			if lv > maxCleared {
				maxCleared = lv
			}
		}
	}
	s.mu.Unlock()
	sort.Ints(clearedList)

	totalLevels := len(allLevels)
	levelsCleared := len(clearedList)
	levelsToGo := totalLevels - levelsCleared
	if levelsToGo < 0 {
		levelsToGo = 0
	}
	nextLevel := maxCleared + 1
	if nextLevel > totalLevels {
		nextLevel = totalLevels
	}

	arcParam := strings.TrimSpace(r.URL.Query().Get("arc"))
	filtered := allLevels
	if arcParam != "" {
		if wantArc, err := strconv.Atoi(arcParam); err == nil {
			filtered = make([]map[string]interface{}, 0)
			for _, lv := range allLevels {
				if a, ok := lv["arc"].(float64); ok && int(a) == wantArc {
					filtered = append(filtered, lv)
				}
			}
		}
	}

	writeJSON(w, http.StatusOK, map[string]interface{}{
		"player":         sess.Username,
		"privacy_mode":   "private",
		"total_levels":   totalLevels,
		"levels_cleared": levelsCleared,
		"levels_to_go":   levelsToGo,
		"next_level":     nextLevel,
		"cleared":        clearedList,
		"levels":         filtered,
	})
}

func (s *AppServer) handleCampaignClear(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "POST required"})
		return
	}
	sess, ok := s.authenticate(r)
	if !ok {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "authentication required"})
		return
	}

	var req struct {
		Player   string `json:"player"`
		Lang     string `json:"lang"`
		Level    int    `json:"level"`
		XPReward int    `json:"xp_reward"`
	}
	if err := decodeJSONBody(w, r, &req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid json"})
		return
	}
	if req.Player != "" && !matchesSessionOwner(sess, req.Player) {
		writeJSON(w, http.StatusForbidden, map[string]string{"error": "forbidden: cross-user campaign modification denied"})
		return
	}
	if req.Level < 1 || req.Level > 60 {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "level 1-60 required"})
		return
	}
	studyLang := normalizeStudyLang(req.Lang)

	s.mu.Lock()
	vault := s.loadOrInitVaultLocked(sess.UserID, sess.Username)
	if studyLang == "ja" {
		vault.CampaignCleared[req.Level] = true
	} else {
		if vault.CampaignClearedByLang == nil {
			vault.CampaignClearedByLang = make(map[string]map[int]bool)
		}
		if vault.CampaignClearedByLang[studyLang] == nil {
			vault.CampaignClearedByLang[studyLang] = make(map[int]bool)
		}
		vault.CampaignClearedByLang[studyLang][req.Level] = true
	}

	xpGain := req.XPReward
	if xpGain <= 0 {
		xpGain = 100
	} else if xpGain > 800 {
		xpGain = 800
	}
	vault.Profile.TotalXP += xpGain
	vault.Profile.Level = (vault.Profile.TotalXP / 100) + 1
	vault.Profile.UpdatedAt = time.Now()
	vault.UpdatedAt = time.Now()
	clearedCount := len(vault.CampaignCleared)
	if studyLang != "ja" {
		clearedCount = len(vault.CampaignClearedByLang[studyLang])
	}
	totalXP := vault.Profile.TotalXP
	s.mu.Unlock()
	s.saveVault(sess.UserID)

	writeJSON(w, http.StatusOK, map[string]interface{}{
		"player":         sess.Username,
		"lang":           studyLang,
		"cleared_level":  req.Level,
		"levels_cleared": clearedCount,
		"total_xp":       totalXP,
	})
}

func resolveRootDir() string {
	candidates := []string{".", ".."}
	if exe, err := os.Executable(); err == nil {
		exeDir := filepath.Dir(exe)
		candidates = append([]string{exeDir}, candidates...)
	}
	for _, c := range candidates {
		if _, err := os.Stat(filepath.Join(c, "web", "index.html")); err == nil {
			if abs, err := filepath.Abs(c); err == nil {
				return abs
			}
		}
	}
	if exe, err := os.Executable(); err == nil {
		return filepath.Dir(exe)
	}
	return "."
}

func openBrowserFallback(targetURL string) {
	switch runtime.GOOS {
	case "windows":
		_ = exec.Command("rundll32", "url.dll,FileProtocolHandler", targetURL).Start()
	case "darwin":
		_ = exec.Command("open", targetURL).Start()
	default:
		_ = exec.Command("xdg-open", targetURL).Start()
	}
}

func main() {
	_, _, isPortable := embeddedWebDataFS()
	addr := flag.String("addr", ":3001", "HTTP listen address")
	root := flag.String("root", "", "Project root containing web/ and data/")
	autoOpen := flag.Bool("open", true, "Open Schatetsu inside standalone native window")
	flag.Parse()

	rootDir := *root
	if rootDir == "" {
		rootDir = resolveRootDir()
	}
	storePath := filepath.Join(rootDir, "db", "schatetsu_store.json")

	app := NewAppServer(rootDir, storePath)
	srv := &http.Server{
		Handler:           app.Routes(),
		ReadHeaderTimeout: 10 * time.Second,
	}

	ln, err := net.Listen("tcp", *addr)
	if err != nil {
		if *autoOpen {
			ln, err = net.Listen("tcp", "127.0.0.1:0")
		}
		if err != nil {
			log.Fatalf("listen error: %v", err)
		}
	}

	port := ln.Addr().(*net.TCPAddr).Port
	displayURL := fmt.Sprintf("http://127.0.0.1:%d", port)

	go func() {
		mode := "Private Vault Mode"
		if isPortable {
			mode = "Portable Standalone Mode"
		}
		log.Printf("[Schatetsu] Serving %s (%s) on %s", rootDir, mode, displayURL)
		if err := srv.Serve(ln); err != nil && err != http.ErrServerClosed {
			log.Fatalf("server error: %v", err)
		}
	}()

	stop := make(chan os.Signal, 1)
	signal.Notify(stop, syscall.SIGINT, syscall.SIGTERM)

	if *autoOpen {
		wvDataDir := filepath.Join(rootDir, "db", ".webview2")
		if !runNativeDesktopWindow(displayURL, wvDataDir) {
			openBrowserFallback(displayURL)
			<-stop
		}
	} else {
		<-stop
	}

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	_ = srv.Shutdown(ctx)
	app.saveAuth()
}
