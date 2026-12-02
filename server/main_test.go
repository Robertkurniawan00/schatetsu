package main

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func setupTestServer(t *testing.T) *AppServer {
	t.Helper()
	tmp := t.TempDir()
	_ = os.MkdirAll(filepath.Join(tmp, "web", "dist"), 0o755)
	_ = os.MkdirAll(filepath.Join(tmp, "data"), 0o755)
	_ = os.MkdirAll(filepath.Join(tmp, "db"), 0o755)
	_ = os.WriteFile(filepath.Join(tmp, "web", "index.html"), []byte("<html>Schatetsu</html>"), 0o644)
	_ = os.WriteFile(filepath.Join(tmp, "data", "hiragana.json"), []byte(`[{"char":"あ","romaji":"a"}]`), 0o644)
	_ = os.WriteFile(filepath.Join(tmp, "data", "textbooks.json"), []byte(`[{"id":"minna_1","title":"Minna no Nihongo I","level":1},{"id":"tobira","title":"Tobira","level":3}]`), 0o644)
	_ = os.WriteFile(filepath.Join(tmp, "data", "jlpt_levels.json"), []byte(`[{"tier":"N5","order":1},{"tier":"N1","order":5}]`), 0o644)
	_ = os.WriteFile(filepath.Join(tmp, "data", "campaign_levels.json"), []byte(`[{"level":1,"arc":1},{"level":2,"arc":1},{"level":11,"arc":2}]`), 0o644)
	return NewAppServer(tmp, filepath.Join(tmp, "db", "store.json"))
}

func registerUserHelper(t *testing.T, handler http.Handler, username, password string) (string, string) {
	t.Helper()
	body, _ := json.Marshal(map[string]string{"username": username, "password": password})
	req := httptest.NewRequest(http.MethodPost, "/api/auth/register", bytes.NewReader(body))
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("register %s expected 200, got %d: %s", username, rec.Code, rec.Body.String())
	}
	var resp struct {
		Token  string `json:"token"`
		UserID string `json:"user_id"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
		t.Fatal(err)
	}
	return resp.Token, resp.UserID
}

func TestHealthEndpoint(t *testing.T) {
	srv := setupTestServer(t)
	req := httptest.NewRequest(http.MethodGet, "/api/health", nil)
	rec := httptest.NewRecorder()
	srv.Routes().ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", rec.Code)
	}
	var res map[string]interface{}
	if err := json.Unmarshal(rec.Body.Bytes(), &res); err != nil {
		t.Fatal(err)
	}
	if res["service"] != "schatetsu" || res["user_isolation"] != "strict_private_vault" {
		t.Fatalf("unexpected health payload: %v", res)
	}
}

func TestStaticAndDataServing(t *testing.T) {
	srv := setupTestServer(t)

	for _, path := range []string{"/", "/data/hiragana.json"} {
		req := httptest.NewRequest(http.MethodGet, path, nil)
		rec := httptest.NewRecorder()
		srv.Routes().ServeHTTP(rec, req)
		if rec.Code != http.StatusOK {
			t.Fatalf("GET %s expected 200, got %d", path, rec.Code)
		}
	}
}

func TestAuthNamedRegisterLoginLogoutNoGuestMode(t *testing.T) {
	srv := setupTestServer(t)
	handler := srv.Routes()

	// Guest endpoint must NOT exist / succeed
	guestReq := httptest.NewRequest(http.MethodPost, "/api/auth/guest", nil)
	guestRec := httptest.NewRecorder()
	handler.ServeHTTP(guestRec, guestReq)
	if guestRec.Code == http.StatusOK {
		t.Fatalf("guest mode must be disabled, expected non-200 got %d", guestRec.Code)
	}

	// Reserved guest/anonymous names must be rejected
	for _, badName := range []string{"guest", "guest_123", "offline_private", "anonymous", "ab"} {
		body := []byte(`{"username":"` + badName + `","password":"secret99"}`)
		req := httptest.NewRequest(http.MethodPost, "/api/auth/register", bytes.NewReader(body))
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, req)
		if rec.Code != http.StatusBadRequest {
			t.Fatalf("expected 400 for reserved/invalid username %q, got %d", badName, rec.Code)
		}
	}

	// Register real named user (with space), verify wrong login, valid login, me, logout
	token, _ := registerUserHelper(t, handler, "Budi Santoso", "secret99")

	badBody := []byte(`{"username":"Budi Santoso","password":"wrong"}`)
	badReq := httptest.NewRequest(http.MethodPost, "/api/auth/login", bytes.NewReader(badBody))
	badRec := httptest.NewRecorder()
	handler.ServeHTTP(badRec, badReq)
	if badRec.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 on wrong password, got %d", badRec.Code)
	}

	okBody := []byte(`{"username":"Budi Santoso","password":"secret99","remember_me":true}`)
	okReq := httptest.NewRequest(http.MethodPost, "/api/auth/login", bytes.NewReader(okBody))
	okRec := httptest.NewRecorder()
	handler.ServeHTTP(okRec, okReq)
	if okRec.Code != http.StatusOK {
		t.Fatalf("expected 200 on valid login, got %d", okRec.Code)
	}
	if !strings.Contains(okRec.Header().Get("Set-Cookie"), "Max-Age=2592000") {
		t.Fatalf("expected persistent Max-Age cookie for remember_me=true, got %q", okRec.Header().Get("Set-Cookie"))
	}

	sessBody := []byte(`{"username":"Budi Santoso","password":"secret99","remember_me":false}`)
	sessReq := httptest.NewRequest(http.MethodPost, "/api/auth/login", bytes.NewReader(sessBody))
	sessRec := httptest.NewRecorder()
	handler.ServeHTTP(sessRec, sessReq)
	if sessRec.Code != http.StatusOK {
		t.Fatalf("expected 200 on remember_me=false login, got %d", sessRec.Code)
	}
	if strings.Contains(sessRec.Header().Get("Set-Cookie"), "Max-Age=") {
		t.Fatalf("expected session-only cookie without Max-Age for remember_me=false, got %q", sessRec.Header().Get("Set-Cookie"))
	}

	meReq := httptest.NewRequest(http.MethodGet, "/api/auth/me", nil)
	meReq.Header.Set("Authorization", "Bearer "+token)
	meRec := httptest.NewRecorder()
	handler.ServeHTTP(meRec, meReq)
	if meRec.Code != http.StatusOK {
		t.Fatalf("expected 200 on /api/auth/me, got %d", meRec.Code)
	}

	outReq := httptest.NewRequest(http.MethodPost, "/api/auth/logout", nil)
	outReq.Header.Set("Authorization", "Bearer "+token)
	outRec := httptest.NewRecorder()
	handler.ServeHTTP(outRec, outReq)
	if outRec.Code != http.StatusOK {
		t.Fatalf("expected 200 on logout, got %d", outRec.Code)
	}

	// Token must now be invalidated
	meReqAfter := httptest.NewRequest(http.MethodGet, "/api/auth/me", nil)
	meReqAfter.Header.Set("Authorization", "Bearer "+token)
	meRecAfter := httptest.NewRecorder()
	handler.ServeHTTP(meRecAfter, meReqAfter)
	if meRecAfter.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 after logout, got %d", meRecAfter.Code)
	}
}

func TestStrictCrossUserIsolationAndPrivateProgress(t *testing.T) {
	srv := setupTestServer(t)
	handler := srv.Routes()

	tokA, uidA := registerUserHelper(t, handler, "hikaru", "passA123")
	tokB, uidB := registerUserHelper(t, handler, "raijin", "passB123")

	// 1. Unauthenticated requests must be rejected with 401
	for _, route := range []string{
		"/api/progress/hikaru",
		"/api/stats/hikaru",
		"/api/srs/hikaru",
		"/api/campaign?player=hikaru",
		"/api/leaderboard",
		"/api/jlpt-records",
	} {
		req := httptest.NewRequest(http.MethodGet, route, nil)
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, req)
		if rec.Code != http.StatusUnauthorized {
			t.Fatalf("unauthenticated GET %s expected 401, got %d", route, rec.Code)
		}
	}

	// 2. Hikaru saves private progress
	payloadA := []byte(`{"total_xp":420,"level":5,"wins":7,"losses":1,"preferred_lang":"id"}`)
	postReq := httptest.NewRequest(http.MethodPost, "/api/progress/hikaru", bytes.NewReader(payloadA))
	postReq.Header.Set("Authorization", "Bearer "+tokA)
	postRec := httptest.NewRecorder()
	handler.ServeHTTP(postRec, postReq)
	if postRec.Code != http.StatusOK {
		t.Fatalf("POST progress expected 200, got %d", postRec.Code)
	}

	// Verify per-user vault file exists cleanly isolated
	if _, err := os.Stat(filepath.Join(srv.usersDir, safeUserID(uidA)+".json")); err != nil {
		t.Fatalf("expected isolated vault file for user A: %v", err)
	}
	if _, err := os.Stat(filepath.Join(srv.usersDir, safeUserID(uidB)+".json")); err != nil {
		t.Fatalf("expected isolated vault file for user B: %v", err)
	}

	// 3. Raijin MUST get 403 Forbidden trying to read or overwrite Hikaru's data
	crossRoutes := []struct {
		method string
		url    string
		body   []byte
	}{
		{http.MethodGet, "/api/progress/hikaru", nil},
		{http.MethodPost, "/api/progress/hikaru", []byte(`{"total_xp":9999}`)},
		{http.MethodGet, "/api/stats/hikaru", nil},
		{http.MethodGet, "/api/srs/hikaru", nil},
		{http.MethodGet, "/api/campaign?player=hikaru", nil},
		{http.MethodPost, "/api/campaign/clear", []byte(`{"player":"hikaru","level":2}`)},
		{http.MethodPost, "/api/quiz-result", []byte(`{"player":"hikaru","item_type":"kanji","item_key":"火","correct":true,"response_ms":1000}`)},
	}
	for _, tc := range crossRoutes {
		req := httptest.NewRequest(tc.method, tc.url, bytes.NewReader(tc.body))
		req.Header.Set("Authorization", "Bearer "+tokB)
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, req)
		if rec.Code != http.StatusForbidden {
			t.Fatalf("cross-user %s %s expected 403, got %d (%s)", tc.method, tc.url, rec.Code, rec.Body.String())
		}
	}

	// 4. Raijin's own progress must start completely fresh (0 XP)
	getReqB := httptest.NewRequest(http.MethodGet, "/api/progress", nil)
	getReqB.Header.Set("Authorization", "Bearer "+tokB)
	getRecB := httptest.NewRecorder()
	handler.ServeHTTP(getRecB, getReqB)
	var profB PlayerProfile
	_ = json.Unmarshal(getRecB.Body.Bytes(), &profB)
	if profB.TotalXP != 0 || profB.Wins != 0 || profB.Name != "raijin" {
		t.Fatalf("raijin progress leaked or corrupted: %+v", profB)
	}

	// 5. Leaderboard MUST NEVER leak Hikaru's XP to Raijin
	lbReq := httptest.NewRequest(http.MethodGet, "/api/leaderboard", nil)
	lbReq.Header.Set("Authorization", "Bearer "+tokB)
	lbRec := httptest.NewRecorder()
	handler.ServeHTTP(lbRec, lbReq)
	var lb struct {
		PrivacyMode string          `json:"privacy_mode"`
		Leaderboard []PlayerProfile `json:"leaderboard"`
	}
	_ = json.Unmarshal(lbRec.Body.Bytes(), &lb)
	if lb.PrivacyMode != "private_isolated" || len(lb.Leaderboard) != 1 || lb.Leaderboard[0].Name != "raijin" {
		t.Fatalf("leaderboard leaked private data: %+v", lb)
	}
}

func TestSM2AlgorithmAndMastery(t *testing.T) {
	now := time.Now()
	item := &SRSItem{Player: "p1", ItemType: "hiragana", ItemKey: "あ", EaseFactor: 2.5}

	ApplySM2(item, true, 1800, now)
	if item.IntervalDays != 1 || item.Repetition != 1 {
		t.Fatalf("expected 1 day after first rep, got %v (rep %d)", item.IntervalDays, item.Repetition)
	}

	ApplySM2(item, true, 2000, now.Add(24*time.Hour))
	if item.IntervalDays != 6 || item.Repetition != 2 {
		t.Fatalf("expected 6 days after second rep, got %v", item.IntervalDays)
	}

	ApplySM2(item, true, 2000, now.Add(7*24*time.Hour))
	if !item.Mastered || item.IntervalDays <= 6 {
		t.Fatalf("expected mastered=true and >6 days interval, got %+v", item)
	}

	ApplySM2(item, false, 7000, now.Add(20*24*time.Hour))
	if item.Mastered || item.Repetition != 0 {
		t.Fatalf("expected reset on wrong answer, got %+v", item)
	}
}

func TestQuizResultAndStatsAndSRSQueue(t *testing.T) {
	srv := setupTestServer(t)
	handler := srv.Routes()
	token, _ := registerUserHelper(t, handler, "sakura", "sakura123")

	q1 := []byte(`{"item_type":"kanji","item_key":"火","correct":true,"response_ms":2100}`)
	q2 := []byte(`{"item_type":"kanji","item_key":"水","correct":false,"response_ms":8500}`)

	for _, body := range [][]byte{q1, q2} {
		req := httptest.NewRequest(http.MethodPost, "/api/quiz-result", bytes.NewReader(body))
		req.Header.Set("Authorization", "Bearer "+token)
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, req)
		if rec.Code != http.StatusOK {
			t.Fatalf("quiz-result expected 200, got %d", rec.Code)
		}
	}

	statsReq := httptest.NewRequest(http.MethodGet, "/api/stats/sakura", nil)
	statsReq.Header.Set("Authorization", "Bearer "+token)
	statsRec := httptest.NewRecorder()
	handler.ServeHTTP(statsRec, statsReq)
	if statsRec.Code != http.StatusOK {
		t.Fatalf("stats expected 200, got %d", statsRec.Code)
	}
	var stats map[string]interface{}
	_ = json.Unmarshal(statsRec.Body.Bytes(), &stats)
	if int(stats["total_seen"].(float64)) != 2 || int(stats["accuracy_pct"].(float64)) != 50 {
		t.Fatalf("unexpected stats: %v", stats)
	}

	srsReq := httptest.NewRequest(http.MethodGet, "/api/srs/sakura", nil)
	srsReq.Header.Set("Authorization", "Bearer "+token)
	srsRec := httptest.NewRecorder()
	handler.ServeHTTP(srsRec, srsReq)
	var srsResp struct {
		Queue []SRSItem `json:"queue"`
	}
	_ = json.Unmarshal(srsRec.Body.Bytes(), &srsResp)
	if len(srsResp.Queue) != 2 || srsResp.Queue[0].ItemKey != "水" {
		t.Fatalf("expected missed item 水 first in SRS queue, got %+v", srsResp.Queue)
	}
}

func TestTextbooksEndpointAndLevelFilter(t *testing.T) {
	srv := setupTestServer(t)
	handler := srv.Routes()

	reqAll := httptest.NewRequest(http.MethodGet, "/api/textbooks", nil)
	recAll := httptest.NewRecorder()
	handler.ServeHTTP(recAll, reqAll)
	if recAll.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", recAll.Code)
	}
	var respAll map[string]interface{}
	_ = json.Unmarshal(recAll.Body.Bytes(), &respAll)
	if int(respAll["count"].(float64)) != 2 {
		t.Fatalf("expected 2 textbooks, got %v", respAll["count"])
	}

	reqL3 := httptest.NewRequest(http.MethodGet, "/api/textbooks?level=3", nil)
	recL3 := httptest.NewRecorder()
	handler.ServeHTTP(recL3, reqL3)
	var respL3 map[string]interface{}
	_ = json.Unmarshal(recL3.Body.Bytes(), &respL3)
	if int(respL3["count"].(float64)) != 1 {
		t.Fatalf("expected 1 level-3 textbook, got %v", respL3["count"])
	}
}

func TestJLPTLevelsEndpoint(t *testing.T) {
	srv := setupTestServer(t)
	handler := srv.Routes()

	req := httptest.NewRequest(http.MethodGet, "/api/jlpt?tier=N5", nil)
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", rec.Code)
	}
	var resp map[string]interface{}
	_ = json.Unmarshal(rec.Body.Bytes(), &resp)
	if int(resp["count"].(float64)) != 1 {
		t.Fatalf("expected 1 N5 level entry, got %v", resp["count"])
	}
}

func TestCampaign60LevelsAndClearProgression(t *testing.T) {
	srv := setupTestServer(t)
	handler := srv.Routes()
	token, _ := registerUserHelper(t, handler, "hikaru", "secret123")

	getReq := httptest.NewRequest(http.MethodGet, "/api/campaign?player=hikaru", nil)
	getReq.Header.Set("Authorization", "Bearer "+token)
	getRec := httptest.NewRecorder()
	handler.ServeHTTP(getRec, getReq)
	if getRec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", getRec.Code)
	}
	var before map[string]interface{}
	_ = json.Unmarshal(getRec.Body.Bytes(), &before)
	if int(before["total_levels"].(float64)) != 3 || int(before["levels_to_go"].(float64)) != 3 {
		t.Fatalf("unexpected initial campaign state: %v", before)
	}

	clearReq := httptest.NewRequest(http.MethodPost, "/api/campaign/clear", bytes.NewReader([]byte(`{"level":1,"xp_reward":80}`)))
	clearReq.Header.Set("Authorization", "Bearer "+token)
	clearRec := httptest.NewRecorder()
	handler.ServeHTTP(clearRec, clearReq)
	if clearRec.Code != http.StatusOK {
		t.Fatalf("clear expected 200, got %d", clearRec.Code)
	}

	afterReq := httptest.NewRequest(http.MethodGet, "/api/campaign", nil)
	afterReq.Header.Set("Authorization", "Bearer "+token)
	afterRec := httptest.NewRecorder()
	handler.ServeHTTP(afterRec, afterReq)
	var after map[string]interface{}
	_ = json.Unmarshal(afterRec.Body.Bytes(), &after)
	if int(after["levels_cleared"].(float64)) != 1 || int(after["levels_to_go"].(float64)) != 2 || int(after["next_level"].(float64)) != 2 {
		t.Fatalf("unexpected after campaign state: %v", after)
	}
}

func TestSecurityHardeningAndPerLanguageVault(t *testing.T) {
	srv := setupTestServer(t)
	handler := srv.Routes()

	// 1. CORS must NOT reflect arbitrary external origins with credentials
	corsReq := httptest.NewRequest(http.MethodGet, "/api/health", nil)
	corsReq.Header.Set("Origin", "https://evil.example")
	corsRec := httptest.NewRecorder()
	handler.ServeHTTP(corsRec, corsReq)
	if got := corsRec.Header().Get("Access-Control-Allow-Origin"); got != "" {
		t.Fatalf("expected empty ACAO for untrusted origin, got %q", got)
	}
	if corsRec.Header().Get("X-Content-Type-Options") != "nosniff" {
		t.Fatalf("expected X-Content-Type-Options nosniff header")
	}

	// 2. Register, test change-pin, and test login brute-force lockout (5 bad attempts -> 429)
	token, _ := registerUserHelper(t, handler, "kenji", "pin1234")
	pinReq := httptest.NewRequest(http.MethodPost, "/api/auth/change-pin", bytes.NewReader([]byte(`{"current_password":"pin1234","new_password":"pin5678"}`)))
	pinReq.Header.Set("Authorization", "Bearer "+token)
	pinRec := httptest.NewRecorder()
	handler.ServeHTTP(pinRec, pinReq)
	if pinRec.Code != http.StatusOK {
		t.Fatalf("change-pin failed: %d %s", pinRec.Code, pinRec.Body.String())
	}

	for i := 0; i < 5; i++ {
		r := httptest.NewRequest(http.MethodPost, "/api/auth/login", bytes.NewReader([]byte(`{"username":"kenji","password":"wrong"}`)))
		r.RemoteAddr = "127.0.0.1:50000"
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, r)
		if w.Code != http.StatusUnauthorized {
			t.Fatalf("attempt %d expected 401, got %d", i, w.Code)
		}
	}
	lockedReq := httptest.NewRequest(http.MethodPost, "/api/auth/login", bytes.NewReader([]byte(`{"username":"kenji","password":"pin5678"}`)))
	lockedReq.RemoteAddr = "127.0.0.1:50000"
	lockedRec := httptest.NewRecorder()
	handler.ServeHTTP(lockedRec, lockedReq)
	if lockedRec.Code != http.StatusTooManyRequests {
		t.Fatalf("expected 429 lockout after 5 failures, got %d", lockedRec.Code)
	}

	// 3. Per-language campaign & exam records isolation (ko != ja)
	koClear := httptest.NewRequest(http.MethodPost, "/api/campaign/clear", bytes.NewReader([]byte(`{"lang":"ko","level":1,"xp_reward":99999}`)))
	koClear.Header.Set("Authorization", "Bearer "+token)
	koRec := httptest.NewRecorder()
	handler.ServeHTTP(koRec, koClear)
	if koRec.Code != http.StatusOK {
		t.Fatalf("ko clear failed: %d", koRec.Code)
	}
	var clearOut map[string]interface{}
	_ = json.Unmarshal(koRec.Body.Bytes(), &clearOut)
	if int(clearOut["total_xp"].(float64)) > 800 {
		t.Fatalf("expected xp_reward clamped <= 800, got %v", clearOut["total_xp"])
	}

	jaCamp := httptest.NewRequest(http.MethodGet, "/api/campaign?lang=ja", nil)
	jaCamp.Header.Set("Authorization", "Bearer "+token)
	jaCampRec := httptest.NewRecorder()
	handler.ServeHTTP(jaCampRec, jaCamp)
	var jaOut map[string]interface{}
	_ = json.Unmarshal(jaCampRec.Body.Bytes(), &jaOut)
	if int(jaOut["levels_cleared"].(float64)) != 0 {
		t.Fatalf("expected ja campaign cleared=0 while ko=1, got %v", jaOut["levels_cleared"])
	}
}

func TestTTSEndpointValidationAndCache(t *testing.T) {
	srv := setupTestServer(t)
	fetchCalls := 0
	mockAudio := append([]byte("ID3\x03\x00\x00\x00\x00\x00\x00"), bytes.Repeat([]byte{0xff, 0xfb, 0x90, 0x00}, 40)...)
	srv.ttsFetchFn = func(_ context.Context, tl, text string) ([]byte, error) {
		fetchCalls++
		if tl != "ja" || text != "こんにちは" {
			t.Fatalf("unexpected tts args: tl=%q text=%q", tl, text)
		}
		return mockAudio, nil
	}
	handler := srv.Routes()

	// POST rejected
	postReq := httptest.NewRequest(http.MethodPost, "/api/tts?lang=ja-JP&text=hi", nil)
	postRec := httptest.NewRecorder()
	handler.ServeHTTP(postRec, postReq)
	if postRec.Code != http.StatusMethodNotAllowed {
		t.Fatalf("expected 405 on POST /api/tts, got %d", postRec.Code)
	}

	// Empty text rejected
	emptyReq := httptest.NewRequest(http.MethodGet, "/api/tts?lang=ja-JP", nil)
	emptyRec := httptest.NewRecorder()
	handler.ServeHTTP(emptyRec, emptyReq)
	if emptyRec.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 on missing text, got %d", emptyRec.Code)
	}

	// Valid request + cache hit verification
	for i := 0; i < 2; i++ {
		req := httptest.NewRequest(http.MethodGet, "/api/tts?lang=ja-JP&text=%E3%81%93%E3%82%93%E3%81%AB%E3%81%A1%E3%81%AF", nil)
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, req)
		if rec.Code != http.StatusOK {
			t.Fatalf("iter %d expected 200, got %d: %s", i, rec.Code, rec.Body.String())
		}
		if ct := rec.Header().Get("Content-Type"); ct != "audio/mpeg" {
			t.Fatalf("expected audio/mpeg, got %q", ct)
		}
		if !bytes.Equal(rec.Body.Bytes(), mockAudio) {
			t.Fatalf("iter %d audio payload mismatch", i)
		}
	}
	if fetchCalls != 1 {
		t.Fatalf("expected second TTS request to hit cache (fetchCalls=1), got %d", fetchCalls)
	}
}
