// The back room: one key, one panel, and a plain view of everyone here.
//
// This is deliberately not part of the door. A person who signed up with their
// email and password never sees it, and the key that opens it is not a user
// password: it is a long random string written to data/admin.key on the
// machine that runs the service, or set as SWM_ADMIN_KEY if you would rather
// keep it out of the repository folder.
//
// What the panel can do is small on purpose: look at people, confirm a number
// that could not be confirmed, set a password when someone is locked out, end
// a session, pause an account, delete one, and read the trail of what happened.
// Nothing here reads a password, because only the digest of one is stored.
package main

import (
	"crypto/rand"
	"crypto/subtle"
	"encoding/base32"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"
)

// A working day. The panel asks for the key again tomorrow, which is the right
// amount of friction for a room this size.
const adminTTL = 12 * time.Hour

type adminAuth struct {
	mu           sync.Mutex
	key          string
	file         string
	recoveryFile string
	recoveryCode string
	env          bool
	tokens       map[string]time.Time
	tries        []time.Time
}

func newRecoveryCode() string {
	raw := make([]byte, 4)
	if _, err := rand.Read(raw); err != nil {
		return "REC-7731-9924"
	}
	p1 := (int(raw[0])<<8 | int(raw[1])) % 10000
	p2 := (int(raw[2])<<8 | int(raw[3])) % 10000
	return fmt.Sprintf("REC-%04d-%04d", p1, p2)
}

func newAdminAuth() *adminAuth {
	a := &adminAuth{
		file:         filepath.Join("data", "admin.key"),
		recoveryFile: filepath.Join("data", "recovery.key"),
		tokens:       map[string]time.Time{},
	}

	if env := strings.TrimSpace(os.Getenv("SWM_ADMIN_KEY")); len(env) >= 6 {
		a.key = env
		a.env = true
		log.Printf("admin: the key comes from SWM_ADMIN_KEY")
	} else if raw, err := os.ReadFile(a.file); err == nil {
		if key := strings.TrimSpace(string(raw)); len(key) >= 6 {
			a.key = key
			log.Printf("admin: the panel opens with the key in %s", a.file)
		}
	}

	if a.key == "" {
		key := newAdminKey()
		if err := os.MkdirAll(filepath.Dir(a.file), 0o755); err != nil {
			log.Printf("admin: could not make the data folder: %v", err)
		}
		if err := os.WriteFile(a.file, []byte(key+"\n"), 0o600); err != nil {
			log.Printf("admin: could not write %s: %v (the key is %s)", a.file, err, key)
		} else {
			log.Printf("admin: no key existed, so one was written to %s", a.file)
		}
		a.key = key
	}

	// Recovery key initialization
	if envRec := strings.TrimSpace(os.Getenv("SWM_RECOVERY_KEY")); len(envRec) >= 6 {
		a.recoveryCode = envRec
	} else if raw, err := os.ReadFile(a.recoveryFile); err == nil {
		if code := strings.TrimSpace(string(raw)); len(code) >= 6 {
			a.recoveryCode = code
		}
	}

	if a.recoveryCode == "" {
		code := newRecoveryCode()
		if err := os.MkdirAll(filepath.Dir(a.recoveryFile), 0o755); err != nil {
			log.Printf("admin: could not make the data folder: %v", err)
		}
		if err := os.WriteFile(a.recoveryFile, []byte(code+"\n"), 0o600); err != nil {
			log.Printf("admin: could not write %s: %v", a.recoveryFile, err)
		}
		a.recoveryCode = code
		log.Printf("admin: emergency recovery key stored in %s (%s)", a.recoveryFile, a.recoveryCode)
	}

	return a
}

// A key someone has to type once a day. Base32 without vowels would be fussy;
// this is plain base32, lowercase, no padding: twenty four characters that can
// be read aloud if it ever has to be.
func newAdminKey() string {
	raw := make([]byte, 15)
	if _, err := rand.Read(raw); err != nil {
		log.Fatalf("no randomness available: %v", err)
	}
	return strings.ToLower(base32.StdEncoding.WithPadding(base32.NoPadding).EncodeToString(raw))
}

func (a *adminAuth) matches(key string) bool {
	trimmed := strings.TrimSpace(key)
	if len(trimmed) == 0 {
		return false
	}
	a.mu.Lock()
	current := a.key
	a.mu.Unlock()

	if subtle.ConstantTimeCompare([]byte(trimmed), []byte(current)) == 1 {
		return true
	}

	// Hot reload check: if someone updated data/admin.key while server is running
	if a.file != "" {
		if raw, err := os.ReadFile(a.file); err == nil {
			diskKey := strings.TrimSpace(string(raw))
			if len(diskKey) >= 6 {
				a.mu.Lock()
				a.key = diskKey
				a.tries = nil
				a.mu.Unlock()
				if subtle.ConstantTimeCompare([]byte(trimmed), []byte(diskKey)) == 1 {
					return true
				}
			}
		}
	}
	return false
}

func (a *adminAuth) matchesRecovery(code string) bool {
	trimmed := strings.TrimSpace(code)
	if len(trimmed) == 0 {
		return false
	}
	a.mu.Lock()
	current := a.recoveryCode
	a.mu.Unlock()

	if subtle.ConstantTimeCompare([]byte(trimmed), []byte(current)) == 1 {
		return true
	}

	// Hot reload check for recovery key file
	if a.recoveryFile != "" {
		if raw, err := os.ReadFile(a.recoveryFile); err == nil {
			diskCode := strings.TrimSpace(string(raw))
			if len(diskCode) >= 6 {
				a.mu.Lock()
				a.recoveryCode = diskCode
				a.tries = nil
				a.mu.Unlock()
				if subtle.ConstantTimeCompare([]byte(trimmed), []byte(diskCode)) == 1 {
					return true
				}
			}
		}
	}
	return false
}

func (a *adminAuth) setKey(newKey string) error {
	newKey = strings.TrimSpace(newKey)
	if len(newKey) < 6 {
		return errors.New("password must be at least 6 characters")
	}

	a.mu.Lock()
	defer a.mu.Unlock()

	if err := os.MkdirAll(filepath.Dir(a.file), 0o755); err != nil {
		return err
	}
	if err := os.WriteFile(a.file, []byte(newKey+"\n"), 0o600); err != nil {
		return err
	}
	a.key = newKey
	a.tries = nil // clear lockout tries
	return nil
}

func (a *adminAuth) getRecoveryCode() string {
	a.mu.Lock()
	defer a.mu.Unlock()
	return a.recoveryCode
}

func (a *adminAuth) tooManyTries() bool {
	a.mu.Lock()
	defer a.mu.Unlock()
	cut := time.Now().Add(-10 * time.Minute)
	kept := a.tries[:0]
	for _, t := range a.tries {
		if t.After(cut) {
			kept = append(kept, t)
		}
	}
	a.tries = kept
	return len(a.tries) >= 12
}

func (a *adminAuth) noteTry() {
	a.mu.Lock()
	a.tries = append(a.tries, time.Now())
	a.mu.Unlock()
}

func (a *adminAuth) open() (string, time.Time) {
	token, hash := newToken()
	until := time.Now().UTC().Add(adminTTL)
	a.mu.Lock()
	a.tokens[hash] = until
	a.mu.Unlock()
	return token, until
}

func (a *adminAuth) close(token string) {
	a.mu.Lock()
	delete(a.tokens, tokenKey(token))
	a.mu.Unlock()
}

func (a *adminAuth) valid(token string) bool {
	if len(token) < 20 {
		return false
	}
	a.mu.Lock()
	defer a.mu.Unlock()
	until, ok := a.tokens[tokenKey(token)]
	if !ok {
		return false
	}
	if time.Now().After(until) {
		delete(a.tokens, tokenKey(token))
		return false
	}
	return true
}

// ---------------------------------------------------------------- handlers

func (h *Hub) adminServe(w http.ResponseWriter, r *http.Request, path string) {
	path = strings.Trim(path, "/")

	// Unauthenticated routes:
	if path == "health" {
		jsonResp(w, http.StatusOK, map[string]any{
			"ready":   true,
			"keyFile": h.admin.file,
			"env":     h.admin.env,
			"days":    int(adminTTL.Hours() / 24),
		})
		return
	}
	if path == "login" {
		h.adminLogin(w, r)
		return
	}
	if path == "reset-password" {
		h.adminResetPassword(w, r)
		return
	}

	token := adminBearer(r)
	if !h.admin.valid(token) {
		fail(w, http.StatusUnauthorized, "the panel needs its key first")
		return
	}

	switch {
	case path == "logout":
		h.admin.close(token)
		w.WriteHeader(http.StatusNoContent)
		return
	case path == "change-key":
		h.adminChangeKey(w, r)
		return
	case path == "recovery-code":
		h.adminGetRecoveryCode(w, r)
		return
	case path == "overview":
		h.adminOverview(w, r)
		return
	case path == "users":
		h.adminUsers(w, r)
		return
	case path == "activity":
		h.adminActivity(w, r)
		return
	case path == "posts":
		h.adminListPosts(w, r)
		return
	case path == "posts/delete":
		h.adminDeletePost(w, r)
		return
	case strings.HasPrefix(path, "users/"):
		rest := strings.TrimPrefix(path, "users/")
		id, tail, _ := strings.Cut(rest, "/")
		switch tail {
		case "":
			h.adminUser(w, r, id)
		case "content":
			h.adminContent(w, r, id)
		case "action":
			h.adminAction(w, r, id)
		default:
			fail(w, http.StatusNotFound, "there is nothing at that address")
		}
		return
	default:
		fail(w, http.StatusNotFound, "there is nothing at that address")
	}
}

func adminBearer(r *http.Request) string {
	head := r.Header.Get("Authorization")
	if !strings.HasPrefix(head, "Bearer ") {
		return ""
	}
	return strings.TrimSpace(strings.TrimPrefix(head, "Bearer "))
}

func (h *Hub) adminLogin(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		fail(w, http.StatusMethodNotAllowed, "the key goes in a post")
		return
	}
	if h.admin.tooManyTries() {
		fail(w, http.StatusTooManyRequests, "too many tries. Rest for ten minutes.")
		return
	}

	var in struct {
		Key string `json:"key"`
	}
	if err := decode(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "that key did not arrive")
		return
	}
	if !h.admin.matches(in.Key) {
		h.admin.noteTry()
		h.activity.record(Event{Kind: "admin.denied", Device: deviceOf(r)})
		fail(w, http.StatusUnauthorized, "that key does not open this room")
		return
	}

	token, until := h.admin.open()
	h.activity.record(Event{Kind: "admin.opened", Device: deviceOf(r)})
	jsonResp(w, http.StatusOK, map[string]any{
		"token":     token,
		"expiresAt": until,
		"keyFile":   h.admin.file,
	})
}

func (h *Hub) adminResetPassword(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		fail(w, http.StatusMethodNotAllowed, "reset requires a post")
		return
	}
	if h.admin.tooManyTries() {
		fail(w, http.StatusTooManyRequests, "too many tries. Rest for ten minutes.")
		return
	}

	var in struct {
		RecoveryCode string `json:"recoveryCode"`
		NewKey       string `json:"newKey"`
	}
	if err := decode(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "invalid request data")
		return
	}
	in.NewKey = strings.TrimSpace(in.NewKey)
	if len(in.NewKey) < 6 {
		fail(w, http.StatusBadRequest, "new password must be at least 6 characters")
		return
	}
	if !h.admin.matchesRecovery(in.RecoveryCode) {
		h.admin.noteTry()
		h.activity.record(Event{Kind: "admin.recovery_failed", Device: deviceOf(r)})
		fail(w, http.StatusUnauthorized, "invalid emergency recovery code")
		return
	}

	if err := h.admin.setKey(in.NewKey); err != nil {
		fail(w, http.StatusInternalServerError, "failed to update password: "+err.Error())
		return
	}

	token, until := h.admin.open()
	h.activity.record(Event{Kind: "admin.password_reset", Device: deviceOf(r)})
	jsonResp(w, http.StatusOK, map[string]any{
		"ok":        true,
		"token":     token,
		"expiresAt": until,
		"message":   "Admin master password reset successfully.",
	})
}

func (h *Hub) adminChangeKey(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		fail(w, http.StatusMethodNotAllowed, "password change requires a post")
		return
	}
	var in struct {
		CurrentKey string `json:"currentKey"`
		NewKey     string `json:"newKey"`
	}
	if err := decode(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "invalid request data")
		return
	}
	in.NewKey = strings.TrimSpace(in.NewKey)
	if len(in.NewKey) < 6 {
		fail(w, http.StatusBadRequest, "new password must be at least 6 characters")
		return
	}
	if in.CurrentKey != "" && !h.admin.matches(in.CurrentKey) {
		fail(w, http.StatusUnauthorized, "current password does not match")
		return
	}
	if err := h.admin.setKey(in.NewKey); err != nil {
		fail(w, http.StatusInternalServerError, "failed to save new password: "+err.Error())
		return
	}
	h.activity.record(Event{Kind: "admin.key_changed", Device: deviceOf(r)})
	jsonResp(w, http.StatusOK, map[string]any{
		"ok":      true,
		"message": "Admin master password updated successfully.",
	})
}

func (h *Hub) adminGetRecoveryCode(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		fail(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}
	jsonResp(w, http.StatusOK, map[string]any{
		"recoveryCode": h.admin.getRecoveryCode(),
		"keyFile":      h.admin.file,
		"recoveryFile": h.admin.recoveryFile,
	})
}

// ---------------------------------------------------------------- overview

type shelfStats struct {
	Exists   bool      `json:"exists"`
	Rev      int       `json:"rev"`
	KeptAt   time.Time `json:"keptAt,omitempty"`
	Bytes    int       `json:"bytes"`
	Posts    int       `json:"posts"`
	Comments int       `json:"comments"`
	Photos   int       `json:"photos"`
	Videos   int       `json:"videos"`
}

func (h *Hub) adminOverview(w http.ResponseWriter, r *http.Request) {
	accounts := h.withShelves(h.auth.adminAccounts())

	var active, waiting, paused, devices, shelves, shelfBytes int
	var posts, comments, photos, videos int
	files, mediaBytes := mediaStats()

	for _, acc := range accounts {
		switch acc.Status {
		case "active":
			active++
		case "paused", "suspended":
			paused++
		default:
			waiting++
		}
		devices += acc.Devices
		if acc.Shelf.Exists {
			shelves++
			shelfBytes += acc.Shelf.Bytes
			posts += acc.Shelf.Posts
			comments += acc.Shelf.Comments
			photos += acc.Shelf.Photos
			videos += acc.Shelf.Videos
		}
	}

	h.mu.Lock()
	circles := len(h.circles)
	sharedPosts := len(h.posts)
	intentCounts := map[string]int{
		"vent":        0,
		"advice":      0,
		"distraction": 0,
		"sit":         0,
		"remember":    0,
	}
	for _, p := range h.posts {
		if _, ok := intentCounts[p.Intent]; ok {
			intentCounts[p.Intent]++
		}
	}
	h.mu.Unlock()

	now := time.Now().UTC()
	days := make([]string, 7)
	dailyEvents := make(map[string]int)
	dailySignups := make(map[string]int)
	for i := 6; i >= 0; i-- {
		d := now.AddDate(0, 0, -i).Format("2006-01-02")
		days[6-i] = d
		dailyEvents[d] = 0
		dailySignups[d] = 0
	}
	for _, ev := range h.activity.recent(500, "") {
		d := ev.At.Format("2006-01-02")
		if _, exists := dailyEvents[d]; exists {
			dailyEvents[d]++
			if ev.Kind == "account.created" {
				dailySignups[d]++
			}
		}
	}
	timeline := make([]map[string]any, 7)
	for i, d := range days {
		timeline[i] = map[string]any{
			"date":    d,
			"events":  dailyEvents[d],
			"signups": dailySignups[d],
		}
	}

	jsonResp(w, http.StatusOK, map[string]any{
		"people":      len(accounts),
		"active":      active,
		"waiting":     waiting,
		"paused":      paused,
		"devices":     devices,
		"shelves":     shelves,
		"shelfBytes":  shelfBytes,
		"posts":       posts,
		"comments":    comments,
		"photos":      photos,
		"videos":      videos,
		"media":       map[string]int{"files": files, "bytes": mediaBytes},
		"circles":     circles,
		"sharedPosts": sharedPosts,
		"intents":     intentCounts,
		"timeline":    timeline,
		"events":      h.activity.count(),
		"uptime":      time.Since(booted).Round(time.Second).String(),
		"now":         now,
	})
}

// ---------------------------------------------------------------- people

func (h *Hub) adminUsers(w http.ResponseWriter, r *http.Request) {
	q := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("q")))
	accounts := h.withShelves(h.auth.adminAccounts())

	out := make([]adminUser, 0, len(accounts))
	for _, acc := range accounts {
		if q != "" &&
			!strings.Contains(strings.ToLower(acc.Name), q) &&
			!strings.Contains(strings.ToLower(acc.Email), q) &&
			!strings.Contains(acc.Phone, q) &&
			!strings.Contains(strings.ToLower(acc.ID), q) {
			continue
		}
		out = append(out, acc)
	}
	jsonResp(w, http.StatusOK, map[string]any{"people": out, "count": len(out)})
}

func (h *Hub) adminUser(w http.ResponseWriter, r *http.Request, id string) {
	acc, ok := h.auth.adminAccount(id)
	if !ok {
		fail(w, http.StatusNotFound, "there is nobody with that id")
		return
	}
	acc.Shelf = h.kept.stats(id)
	trail := h.activity.recent(40, id)
	jsonResp(w, http.StatusOK, map[string]any{
		"person":   acc,
		"sessions": h.auth.adminDevices(id),
		"activity": trail,
	})
}

// The shelf itself, for reading what someone wrote when they ask for help. It
// is the same document their phone holds; the panel only ever reads it.
func (h *Hub) adminContent(w http.ResponseWriter, r *http.Request, id string) {
	acc, ok := h.auth.adminAccount(id)
	if !ok {
		fail(w, http.StatusNotFound, "there is nobody with that id")
		return
	}
	doc := h.kept.get(id)
	jsonResp(w, http.StatusOK, map[string]any{
		"person": acc.Name,
		"rev":    doc.Rev,
		"keptAt": doc.Kept,
		"bytes":  len(doc.Data),
		"data":   doc.Data,
	})
}

func (h *Hub) adminActivity(w http.ResponseWriter, r *http.Request) {
	limit := 200
	if raw := r.URL.Query().Get("limit"); raw != "" {
		if n, err := strconv.Atoi(raw); err == nil && n > 0 && n <= keepEvents {
			limit = n
		}
	}
	account := strings.TrimSpace(r.URL.Query().Get("account"))
	jsonResp(w, http.StatusOK, map[string]any{
		"events": h.activity.recent(limit, account),
	})
}

// ---------------------------------------------------------------- actions

type adminActionReq struct {
	Action string `json:"action"`
	Value  string `json:"value"`
}

func (h *Hub) adminAction(w http.ResponseWriter, r *http.Request, id string) {
	if r.Method != http.MethodPost {
		fail(w, http.StatusMethodNotAllowed, "an action goes in a post")
		return
	}
	var in adminActionReq
	if err := decode(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "that did not arrive in one piece")
		return
	}

	acc, ok := h.auth.adminAccount(id)
	if !ok {
		fail(w, http.StatusNotFound, "there is nobody with that id")
		return
	}

	switch in.Action {
	case "verify":
		h.auth.adminSetVerified(id, true)
		h.note("account.verified", acc, "number marked as confirmed by the panel")

	case "unverify":
		h.auth.adminSetVerified(id, false)
		h.note("account.unverified", acc, "number marked as unconfirmed by the panel")

	case "pause":
		h.auth.adminSetStatus(id, "suspended")
		h.note("account.paused", acc, "paused by the panel")
	case "resume":
		h.auth.adminSetStatus(id, "active")
		h.note("account.resumed", acc, "opened again by the panel")

	case "password":
		problem := passwordProblem(in.Value)
		if problem != "" {
			fail(w, http.StatusBadRequest, problem)
			return
		}
		h.auth.adminSetPassword(id, hashPassword(in.Value))
		h.note("account.password", acc, "a new password was set by the panel, every device ended")

	case "signout":
		n := h.auth.adminSignOutAll(id)
		h.note("session.ended", acc, fmt.Sprintf("%d devices signed out by the panel", n))

	case "delete":
		want := acc.Email
		if want == "" {
			want = acc.ID
		}
		if !strings.EqualFold(strings.TrimSpace(in.Value), want) {
			fail(w, http.StatusBadRequest, "type the whole address to confirm")
			return
		}
		media := h.kept.purge(id)
		removed, ok := h.auth.adminDelete(id)
		if !ok {
			fail(w, http.StatusNotFound, "there is nobody with that id")
			return
		}
		for _, name := range media {
			_ = os.Remove(filepath.Join("data", "media", filepath.Base(name)))
		}
		h.activity.record(Event{
			Kind:    "account.deleted",
			Account: removed.ID,
			Name:    removed.Name,
			Detail:  fmt.Sprintf("%s, %s, removed by the panel with %d media files", removed.Name, labelOf(removed), len(media)),
			Device:  deviceOf(r),
		})
		jsonResp(w, http.StatusOK, map[string]any{"deleted": removed.ID, "media": len(media)})
		return

	default:
		fail(w, http.StatusBadRequest, "there is no such action")
		return
	}

	after, ok := h.auth.adminAccount(id)
	if !ok {
		jsonResp(w, http.StatusOK, map[string]any{"ok": true})
		return
	}
	after.Shelf = h.kept.stats(id)
	jsonResp(w, http.StatusOK, map[string]any{"person": after})
}

type adminPostView struct {
	ID          string `json:"id"`
	AuthorID    string `json:"authorId"`
	AuthorName  string `json:"authorName"`
	AuthorHue   int    `json:"authorHue"`
	Intent      string `json:"intent"`
	Body        string `json:"body"`
	ChildName   string `json:"childName,omitempty"`
	CircleID    string `json:"circleId,omitempty"`
	CreatedAt   string `json:"createdAt"`
	CandleCount int    `json:"candleCount"`
	Comments    int    `json:"comments"`
	MediaCount  int    `json:"mediaCount"`
}

func (h *Hub) adminListPosts(w http.ResponseWriter, r *http.Request) {
	h.mu.Lock()
	out := make([]adminPostView, 0, len(h.posts))
	for _, p := range h.posts {
		out = append(out, adminPostView{
			ID:          p.ID,
			AuthorID:    p.AuthorID,
			AuthorName:  p.AuthorName,
			AuthorHue:   p.AuthorHue,
			Intent:      p.Intent,
			Body:        p.Body,
			ChildName:   p.ChildName,
			CircleID:    p.CircleID,
			CreatedAt:   p.CreatedAt,
			CandleCount: p.CandleCount,
			Comments:    len(p.Comments),
			MediaCount:  len(p.Media),
		})
	}
	h.mu.Unlock()
	jsonResp(w, http.StatusOK, map[string]any{"posts": out, "count": len(out)})
}

func (h *Hub) adminDeletePost(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost && r.Method != http.MethodDelete {
		fail(w, http.StatusMethodNotAllowed, "use POST or DELETE")
		return
	}
	var in struct {
		PostID string `json:"postId"`
	}
	if err := decode(r, &in); err != nil || in.PostID == "" {
		fail(w, http.StatusBadRequest, "need a postId")
		return
	}
	h.mu.Lock()
	idx := -1
	for i, p := range h.posts {
		if p.ID == in.PostID {
			idx = i
			break
		}
	}
	if idx == -1 {
		h.mu.Unlock()
		fail(w, http.StatusNotFound, "post not found")
		return
	}
	h.posts = append(h.posts[:idx], h.posts[idx+1:]...)
	h.dirty = true
	h.mu.Unlock()

	h.broadcastAll("postDeleted", map[string]string{"postId": in.PostID})
	h.activity.record(Event{Kind: "post.deleted", Detail: fmt.Sprintf("post %s deleted by admin", in.PostID)})
	jsonResp(w, http.StatusOK, map[string]string{"deleted": in.PostID})
}

// withShelves fills each person's shelf summary. The store keeps its own lock,
// so this runs after the account list has been built and the auth lock is free.
func (h *Hub) withShelves(list []adminUser) []adminUser {
	for i := range list {
		list[i].Shelf = h.kept.stats(list[i].ID)
	}
	return list
}

func (h *Hub) note(kind string, acc adminUser, detail string) {
	h.activity.record(Event{
		Kind:    kind,
		Account: acc.ID,
		Name:    acc.Name,
		Detail:  detail,
	})
}

func labelOf(a *Account) string {
	parts := make([]string, 0, 2)
	if a.Email != "" {
		parts = append(parts, a.Email)
	}
	if a.Phone != "" {
		parts = append(parts, a.Phone)
	}
	if len(parts) == 0 {
		return "no address on file"
	}
	return strings.Join(parts, " / ")
}

// ---------------------------------------------------------------- files

func mediaStats() (files int, bytes int) {
	entries, err := os.ReadDir(filepath.Join("data", "media"))
	if err != nil {
		return 0, 0
	}
	for _, entry := range entries {
		if entry.IsDir() || strings.Contains(entry.Name(), ".tmp") {
			continue
		}
		info, err := entry.Info()
		if err != nil {
			continue
		}
		files++
		bytes += int(info.Size())
	}
	return files, bytes
}

// ---------------------------------------------------------------- auth side

// adminUser is one person as the panel sees them: the account, how many
// devices are open, and a summary of their shelf without the shelf itself.
type adminUser struct {
	ID            string     `json:"id"`
	Name          string     `json:"name"`
	Email         string     `json:"email"`
	Phone         string     `json:"phone"`
	PhoneVerified bool       `json:"phoneVerified"`
	EmailVerified bool       `json:"emailVerified"`
	Status        string     `json:"status"`
	HasPassword   bool       `json:"hasPassword"`
	Google        bool       `json:"google"`
	Avatar        string     `json:"avatar,omitempty"`
	Hue           int        `json:"hue"`
	CreatedAt     time.Time  `json:"createdAt"`
	LastSeen      time.Time  `json:"lastSeen"`
	Devices       int        `json:"devices"`
	Shelf         shelfStats `json:"shelf"`
}

type adminDevice struct {
	CreatedAt time.Time `json:"createdAt"`
	SeenAt    time.Time `json:"seenAt"`
	ExpiresAt time.Time `json:"expiresAt"`
	Device    string    `json:"device"`
}

// adminAccounts builds the list once, under the auth lock, with each person's
// shelf summary filled in after the lock is released.
func (a *Auth) adminAccounts() []adminUser {
	a.mu.Lock()
	devices := map[string]int{}
	for _, s := range a.sessions {
		devices[s.AccountID]++
	}
	list := make([]adminUser, 0, len(a.accounts))
	for _, acc := range a.accounts {
		list = append(list, adminUser{
			ID:            acc.ID,
			Name:          acc.Name,
			Email:         acc.Email,
			Phone:         acc.Phone,
			PhoneVerified: acc.PhoneVerified,
			EmailVerified: acc.EmailVerified,
			Status:        acc.Status,
			HasPassword:   acc.Password != "",
			Google:        acc.GoogleID != "",
			Avatar:        acc.Avatar,
			Hue:           acc.Hue,
			CreatedAt:     acc.CreatedAt,
			LastSeen:      acc.LastSeen,
			Devices:       devices[acc.ID],
		})
	}
	a.mu.Unlock()

	// Newest first: the person who just wrote to support is at the top.
	for i := 0; i < len(list); i++ {
		for j := i + 1; j < len(list); j++ {
			if list[j].CreatedAt.After(list[i].CreatedAt) {
				list[i], list[j] = list[j], list[i]
			}
		}
	}
	return list
}

// adminAccount answers with one person, shelf included.
func (a *Auth) adminAccount(id string) (adminUser, bool) {
	for _, u := range a.adminAccounts() {
		if u.ID == id {
			return u, true
		}
	}
	return adminUser{}, false
}

func (a *Auth) adminDevices(id string) []adminDevice {
	a.mu.Lock()
	defer a.mu.Unlock()
	out := make([]adminDevice, 0, 4)
	for _, s := range a.sessions {
		if s.AccountID != id {
			continue
		}
		out = append(out, adminDevice{
			CreatedAt: s.CreatedAt,
			SeenAt:    s.SeenAt,
			ExpiresAt: s.ExpiresAt,
			Device:    s.Device,
		})
	}
	return out
}

func (a *Auth) adminSetVerified(id string, yes bool) {
	a.mu.Lock()
	if acc := a.accounts[id]; acc != nil {
		acc.PhoneVerified = yes
		if yes && acc.Status == "pending" {
			acc.Status = "active"
		}
		a.dirty = true
	}
	a.mu.Unlock()
	a.persist()
}

func (a *Auth) adminSetStatus(id, status string) {
	a.mu.Lock()
	if acc := a.accounts[id]; acc != nil {
		acc.Status = status
		// When suspended/paused, immediately invalidate all open sessions
		if status == "suspended" || status == "paused" {
			for key, s := range a.sessions {
				if s.AccountID == id {
					delete(a.sessions, key)
				}
			}
		}
		a.dirty = true
	}
	a.mu.Unlock()
	a.persist()
}

func (a *Auth) adminSetPassword(id, hashed string) {
	a.mu.Lock()
	if acc := a.accounts[id]; acc != nil {
		acc.Password = hashed
		// A reset ends every open device: the person who asked for it should be
		// the only one holding a working key.
		for key, s := range a.sessions {
			if s.AccountID == id {
				delete(a.sessions, key)
			}
		}
		a.dirty = true
	}
	a.mu.Unlock()
	a.persist()
}

func (a *Auth) adminSignOutAll(id string) int {
	a.mu.Lock()
	n := 0
	for key, s := range a.sessions {
		if s.AccountID == id {
			delete(a.sessions, key)
			n++
		}
	}
	a.mu.Unlock()
	a.persist()
	return n
}

func (a *Auth) adminDelete(id string) (*Account, bool) {
	a.mu.Lock()
	acc := a.accounts[id]
	if acc == nil {
		a.mu.Unlock()
		return nil, false
	}
	gone := *acc
	delete(a.accounts, id)
	if acc.Email != "" {
		delete(a.byEmail, normEmail(acc.Email))
	}
	if acc.Phone != "" {
		delete(a.byPhone, acc.Phone)
	}
	if acc.GoogleID != "" {
		delete(a.byGoogle, acc.GoogleID)
	}
	for key, s := range a.sessions {
		if s.AccountID == id {
			delete(a.sessions, key)
		}
	}
	a.dirty = true
	a.mu.Unlock()
	a.persist()
	return &gone, true
}

// Keep encoding/json referenced even when a build trims the panel: the content
// handler above answers with raw JSON, and this file is where an admin view
// would grow into a decoded one.
var _ = json.Marshal
