// Accounts, sessions, and the codes that prove a number is yours.
//
// The rest of this service holds rooms and messages, which are shared. This
// file holds identity, which is not: one person, one account, one number, one
// address. Those are enforced the way a UNIQUE index enforces them, under a
// single lock, before anything is written. accounts.json is the only store, so
// there is no second copy that could disagree.
//
// Passwords are never kept. What is kept is a PBKDF2-HMAC-SHA256 digest with
// its own salt and the number of rounds used to make it, so the cost can be
// raised later without breaking the accounts made today.
package main

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"math/big"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"time"
)

const (
	// OWASP's floor for PBKDF2-HMAC-SHA256 is 600,000. That is a second on a
	// small phone, and this service is one laptop for a family, so the cost is
	// set high enough to be real and low enough that signing in stays quick.
	pbkdf2Rounds = 210000
	pbkdf2KeyLen = 32

	// A session lasts half a year. Someone coming back after a hard month
	// should not be asked who they are.
	sessionTTL = 180 * 24 * time.Hour
	codeTTL    = 10 * time.Minute
	// Between two texts to the same number.
	codeCooldown = 30 * time.Second
	// A six digit code seen five times wrongly is spent, not guessed at.
	maxCodeTries    = 5
	maxSendsPerHr   = 8
	maxAccountsFile = 8 << 20
)

var (
	errNoAccount = errors.New("no account")
	errNoCode    = errors.New("no code")
)

// Account is one person. Email and Phone are the unique keys (see schema.sql
// for the same table as a real database would declare it).
type Account struct {
	ID            string    `json:"id"`
	Name          string    `json:"name"`
	Email         string    `json:"email,omitempty"`
	Phone         string    `json:"phone,omitempty"`
	PhoneVerified bool      `json:"phoneVerified"`
	EmailVerified bool      `json:"emailVerified"`
	Password      string    `json:"password,omitempty"`
	GoogleID      string    `json:"googleId,omitempty"`
	Avatar        string    `json:"avatar,omitempty"`
	Hue           int       `json:"hue"`
	Status        string    `json:"status"`
	CreatedAt     time.Time `json:"createdAt"`
	LastSeen      time.Time `json:"lastSeen"`
}

func (a *Account) active() bool { return a.Status == "active" }

// Session is a signed in device. Only the hash of the token is stored: a copy
// of accounts.json cannot be used to sign in as anyone.
type Session struct {
	TokenHash string    `json:"tokenHash"`
	AccountID string    `json:"accountId"`
	CreatedAt time.Time `json:"createdAt"`
	ExpiresAt time.Time `json:"expiresAt"`
	SeenAt    time.Time `json:"seenAt"`
	Device    string    `json:"device,omitempty"`
}

// challenge is one code in flight. It lives in memory only: a restart at three
// in the morning should not leave a usable code on disk.
type challenge struct {
	ID        string
	AccountID string
	Purpose   string // signup | login | reset
	Phone     string
	CodeHash  string
	ExpiresAt time.Time
	SentAt    time.Time
	Tries     int
	Sends     int
	Used      bool
}

type authDisk struct {
	Accounts []*Account `json:"accounts"`
	Sessions []*Session `json:"sessions"`
}

// Auth is the whole of identity. One lock, because every write here has to
// weigh the unique keys and the write together.
type Auth struct {
	mu         sync.Mutex
	accounts   map[string]*Account
	byEmail    map[string]string
	byPhone    map[string]string
	byGoogle   map[string]string
	sessions   map[string]*Session
	challenges map[string]*challenge
	sends      map[string][]time.Time
	sms        SMS
	google     GoogleVerifier
	path       string
	dirty      bool
	// trail is where the door writes what happened. The hub owns the log and
	// sets this, so this file never depends on the panel.
	trail func(Event)
}

func newAuth() *Auth {
	a := &Auth{
		accounts:   map[string]*Account{},
		byEmail:    map[string]string{},
		byPhone:    map[string]string{},
		byGoogle:   map[string]string{},
		sessions:   map[string]*Session{},
		challenges: map[string]*challenge{},
		sends:      map[string][]time.Time{},
		sms:        smsFromEnv(),
		google:     googleFromEnv(),
		path:       filepath.Join("data", "accounts.json"),
	}
	a.load()
	return a
}

// ---------------------------------------------------------------- storage

func (a *Auth) load() {
	raw, err := os.ReadFile(a.path)
	if err != nil {
		return
	}
	if len(raw) > maxAccountsFile {
		log.Printf("accounts file is far too large, starting fresh")
		return
	}
	var d authDisk
	if err := json.Unmarshal(raw, &d); err != nil {
		log.Printf("accounts unreadable, starting fresh: %v", err)
		return
	}
	now := time.Now().UTC()
	for _, acc := range d.Accounts {
		if acc == nil || acc.ID == "" {
			continue
		}
		if acc.Status == "" {
			acc.Status = "active"
		}
		a.accounts[acc.ID] = acc
		// The indexes are rebuilt rather than trusted, so a hand edited file
		// cannot quietly point one address at two people.
		if acc.Email != "" {
			a.byEmail[acc.Email] = acc.ID
		}
		if acc.Phone != "" {
			a.byPhone[acc.Phone] = acc.ID
		}
		if acc.GoogleID != "" {
			a.byGoogle[acc.GoogleID] = acc.ID
		}
	}
	for _, s := range d.Sessions {
		if s == nil || s.TokenHash == "" || a.accounts[s.AccountID] == nil {
			continue
		}
		if now.After(s.ExpiresAt) {
			continue
		}
		a.sessions[s.TokenHash] = s
	}
	log.Printf("restored %d accounts, %d signed in devices", len(a.accounts), len(a.sessions))
}

// persist writes the whole of identity. Called only after a change that
// matters (a new account, a new session, a password reset), so it is rare and
// does not need the debounce the chat store has.
func (a *Auth) persist() {
	a.mu.Lock()
	now := time.Now().UTC()
	d := authDisk{
		Accounts: make([]*Account, 0, len(a.accounts)),
		Sessions: make([]*Session, 0, len(a.sessions)),
	}
	for _, acc := range a.accounts {
		d.Accounts = append(d.Accounts, acc)
	}
	for _, s := range a.sessions {
		if now.After(s.ExpiresAt) {
			continue
		}
		d.Sessions = append(d.Sessions, s)
	}
	a.dirty = false
	a.mu.Unlock()

	raw, err := json.MarshalIndent(d, "", "  ")
	if err != nil {
		log.Printf("could not encode accounts: %v", err)
		return
	}
	if err := os.MkdirAll("data", 0o755); err != nil {
		log.Printf("could not make the data folder: %v", err)
		return
	}
	tmp := a.path + ".tmp"
	// Identity is the one file worth locking down: it holds password digests.
	if err := os.WriteFile(tmp, raw, 0o600); err != nil {
		log.Printf("could not write accounts: %v", err)
		return
	}
	if err := os.Rename(tmp, a.path); err != nil {
		log.Printf("could not swap accounts: %v", err)
	}
}

// sweep drops what has expired. Codes and devices both have an end.
func (a *Auth) sweep() {
	for range time.Tick(10 * time.Minute) {
		a.mu.Lock()
		now := time.Now().UTC()
		for id, c := range a.challenges {
			if now.After(c.ExpiresAt) || c.Used {
				delete(a.challenges, id)
			}
		}
		gone := false
		for key, s := range a.sessions {
			if now.After(s.ExpiresAt) {
				delete(a.sessions, key)
				gone = true
			}
		}
		for phone, times := range a.sends {
			kept := times[:0]
			for _, t := range times {
				if now.Sub(t) < time.Hour {
					kept = append(kept, t)
				}
			}
			if len(kept) == 0 {
				delete(a.sends, phone)
			} else {
				a.sends[phone] = kept
			}
		}
		a.mu.Unlock()
		if gone {
			a.persist()
		}
	}
}

// ---------------------------------------------------------------- passwords

// pbkdf2SHA256 is PBKDF2 as RFC 8018 defines it, over HMAC-SHA256. Written
// here because this service keeps to the standard library, and because a
// dependency-free build is one less thing that can go stale on a laptop.
func pbkdf2SHA256(password, salt []byte, rounds, keyLen int) []byte {
	prf := hmac.New(sha256.New, password)
	block := make([]byte, 4)
	need := (keyLen + sha256.Size - 1) / sha256.Size
	out := make([]byte, 0, need*sha256.Size)
	u := make([]byte, sha256.Size)
	t := make([]byte, sha256.Size)

	for n := 1; n <= need; n++ {
		block[0] = byte(n >> 24)
		block[1] = byte(n >> 16)
		block[2] = byte(n >> 8)
		block[3] = byte(n)
		prf.Reset()
		prf.Write(salt)
		prf.Write(block)
		u = prf.Sum(u[:0])
		copy(t, u)
		for i := 1; i < rounds; i++ {
			prf.Reset()
			prf.Write(u)
			u = prf.Sum(u[:0])
			for j := range t {
				t[j] ^= u[j]
			}
		}
		out = append(out, t...)
	}
	return out[:keyLen]
}

// hashPassword returns pbkdf2$rounds$salt$digest. The salt is new every time,
// so two people with the same password do not share a digest.
func hashPassword(password string) string {
	salt := make([]byte, 16)
	if _, err := rand.Read(salt); err != nil {
		// crypto/rand failing is not a case to paper over.
		log.Fatalf("no randomness available: %v", err)
	}
	key := pbkdf2SHA256([]byte(password), salt, pbkdf2Rounds, pbkdf2KeyLen)
	return fmt.Sprintf("pbkdf2$%d$%s$%s",
		pbkdf2Rounds,
		base64.RawStdEncoding.EncodeToString(salt),
		base64.RawStdEncoding.EncodeToString(key))
}

func checkPassword(stored, password string) bool {
	parts := strings.Split(stored, "$")
	if len(parts) != 4 || parts[0] != "pbkdf2" {
		return false
	}
	var rounds int
	if _, err := fmt.Sscanf(parts[1], "%d", &rounds); err != nil || rounds < 1000 {
		return false
	}
	salt, err := base64.RawStdEncoding.DecodeString(parts[2])
	if err != nil {
		return false
	}
	want, err := base64.RawStdEncoding.DecodeString(parts[3])
	if err != nil || len(want) == 0 {
		return false
	}
	got := pbkdf2SHA256([]byte(password), salt, rounds, len(want))
	return subtle.ConstantTimeCompare(got, want) == 1
}

// burnPassword spends the same time on a password that cannot match, so a
// wrong address and a wrong password are not told apart by a stopwatch.
func burnPassword(password string) {
	salt := []byte("still-with-me-timing-pad")
	_ = pbkdf2SHA256([]byte(password), salt, pbkdf2Rounds, pbkdf2KeyLen)
}

// ---------------------------------------------------------------- codes

func randomCode() string {
	n, err := rand.Int(rand.Reader, big.NewInt(1000000))
	if err != nil {
		log.Fatalf("no randomness available: %v", err)
	}
	return fmt.Sprintf("%06d", n.Int64())
}

func codeHash(id, code string) string {
	sum := sha256.Sum256([]byte(id + ":" + code))
	return hex.EncodeToString(sum[:])
}

func newToken() (string, string) {
	raw := make([]byte, 32)
	if _, err := rand.Read(raw); err != nil {
		log.Fatalf("no randomness available: %v", err)
	}
	token := base64.RawURLEncoding.EncodeToString(raw)
	sum := sha256.Sum256([]byte(token))
	return token, hex.EncodeToString(sum[:])
}

func tokenKey(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}

type challengeView struct {
	ID        string    `json:"id"`
	Purpose   string    `json:"purpose"`
	Phone     string    `json:"phone"`
	ExpiresAt time.Time `json:"expiresAt"`
	Cooldown  int       `json:"cooldown"`
	// DevCode is only filled when no SMS provider is configured, so the flow
	// can be walked end to end on the laptop that runs it.
	DevCode  string `json:"devCode,omitempty"`
	Delivery string `json:"delivery"`
}

func maskPhone(phone string) string {
	if len(phone) <= 8 {
		return phone
	}
	// The country code stays: a person recognises +233 before they recognise
	// four digits, and the middle is the part that has to be hidden.
	return phone[:4] + " ••• " + phone[len(phone)-4:]
}

// startCode makes a code for a challenge and tries to deliver it. It must be
// called with the lock free: sending a text can take a second.
func (a *Auth) startCode(acc *Account, purpose string) (*challengeView, error) {
	if acc.Phone == "" {
		return nil, errors.New("this account has no number to send a code to")
	}
	now := time.Now().UTC()

	a.mu.Lock()
	// One number cannot be used as a text cannon.
	recent := a.sends[acc.Phone]
	kept := recent[:0]
	for _, t := range recent {
		if now.Sub(t) < time.Hour {
			kept = append(kept, t)
		}
	}
	a.sends[acc.Phone] = kept
	if len(kept) >= maxSendsPerHr {
		a.mu.Unlock()
		return nil, errors.New("too many codes have gone to this number. Try again in an hour")
	}
	// A code for the same person and reason replaces the last one, so a
	// person who tapped twice does not have two live codes.
	for id, c := range a.challenges {
		if c.AccountID == acc.ID && c.Purpose == purpose && !c.Used {
			delete(a.challenges, id)
		}
	}
	code := randomCode()
	ch := &challenge{
		ID:        newID("ch"),
		AccountID: acc.ID,
		Purpose:   purpose,
		Phone:     acc.Phone,
		ExpiresAt: now.Add(codeTTL),
		SentAt:    now,
		Sends:     1,
	}
	// The hash is bound to the challenge id, so one code cannot be replayed
	// as another.
	ch.CodeHash = codeHash(ch.ID, code)
	a.challenges[ch.ID] = ch
	a.sends[acc.Phone] = append(a.sends[acc.Phone], now)
	a.mu.Unlock()

	view := &challengeView{
		ID:        ch.ID,
		Purpose:   purpose,
		Phone:     maskPhone(acc.Phone),
		ExpiresAt: ch.ExpiresAt,
		Cooldown:  int(codeCooldown.Seconds()),
		Delivery:  "sent",
	}

	if !a.sms.enabled {
		isProd := strings.EqualFold(os.Getenv("ENV"), "production") ||
			strings.EqualFold(os.Getenv("NODE_ENV"), "production") ||
			os.Getenv("PRODUCTION") == "true" ||
			os.Getenv("PRODUCTION") == "1"
		if isProd {
			view.Delivery = "sms_not_configured"
			log.Printf("WARNING: SMS provider not configured in production mode for %s", maskPhone(acc.Phone))
		} else {
			view.Delivery = "on screen"
			view.DevCode = code
		}
		return view, nil
	}
	body := fmt.Sprintf("%s is your Still With Me code. It lasts ten minutes. If this was not you, ignore this message.", code)
	if err := a.sms.send(acc.Phone, body); err != nil {
		log.Printf("sms to %s failed: %v", maskPhone(acc.Phone), err)
		view.Delivery = "failed"
	}
	return view, nil
}

// takeCode spends a code. Every wrong guess counts, and a code that is spent
// is gone in the same breath as the success.
func (a *Auth) takeCode(id, code string) (*challenge, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	ch := a.challenges[id]
	if ch == nil || ch.Used {
		return nil, errNoCode
	}
	if time.Now().UTC().After(ch.ExpiresAt) {
		delete(a.challenges, id)
		return nil, errNoCode
	}
	ch.Tries++
	if ch.Tries > maxCodeTries {
		delete(a.challenges, id)
		return nil, errNoCode
	}
	if subtle.ConstantTimeCompare([]byte(codeHash(ch.ID, strings.TrimSpace(code))), []byte(ch.CodeHash)) != 1 {
		return nil, errors.New("code")
	}
	ch.Used = true
	acc := a.accounts[ch.AccountID]
	if acc == nil {
		return nil, errNoAccount
	}
	return ch, nil
}

// ---------------------------------------------------------------- sessions

func (a *Auth) newSession(acc *Account, device string) (string, *Session) {
	now := time.Now().UTC()
	token, key := newToken()
	s := &Session{
		TokenHash: key,
		AccountID: acc.ID,
		CreatedAt: now,
		ExpiresAt: now.Add(sessionTTL),
		SeenAt:    now,
		Device:    strings.TrimSpace(device),
	}
	a.mu.Lock()
	a.sessions[key] = s
	acc.LastSeen = now
	a.dirty = true
	a.mu.Unlock()
	a.persist()
	return token, s
}

// bearer reads the token from the request and hands back the person it belongs
// to. The token is never compared as text: only its hash exists here.
func (a *Auth) bearer(r *http.Request) (*Account, *Session) {
	head := r.Header.Get("Authorization")
	if !strings.HasPrefix(head, "Bearer ") {
		return nil, nil
	}
	raw := strings.TrimSpace(strings.TrimPrefix(head, "Bearer "))
	if len(raw) < 20 {
		return nil, nil
	}
	key := tokenKey(raw)
	now := time.Now().UTC()

	a.mu.Lock()
	defer a.mu.Unlock()
	s := a.sessions[key]
	if s == nil {
		return nil, nil
	}
	if now.After(s.ExpiresAt) {
		delete(a.sessions, key)
		return nil, nil
	}
	acc := a.accounts[s.AccountID]
	if acc == nil {
		return nil, nil
	}
	// A paused account stops at the door too, not only on the next sign in.
	// Without this an open session would outlive the pause.
	if acc.Status == "suspended" || acc.Status == "paused" {
		return nil, nil
	}
	// Last seen is refreshed at most every five minutes: a live stream opening
	// and closing should not rewrite the file each time.
	if now.Sub(s.SeenAt) > 5*time.Minute {
		s.SeenAt = now
		acc.LastSeen = now
		a.dirty = true
	}
	return acc, s
}

// note puts one line in the trail. account may be nil, and the trail may not be
// set yet, in which case nothing happens: a missing log must not fail a sign in.
func (a *Auth) note(kind string, acc *Account, detail, device string) {
	if a.trail == nil {
		return
	}
	e := Event{Kind: kind, Detail: detail, Device: device}
	if acc != nil {
		e.Account = acc.ID
		e.Name = acc.Name
	}
	a.trail(e)
}

func (a *Auth) revokeAll(accountID string) {
	a.mu.Lock()
	for key, s := range a.sessions {
		if s.AccountID == accountID {
			delete(a.sessions, key)
		}
	}
	a.dirty = true
	a.mu.Unlock()
}

// ---------------------------------------------------------------- identity

type accountView struct {
	ID            string    `json:"id"`
	Name          string    `json:"name"`
	Email         string    `json:"email,omitempty"`
	Phone         string    `json:"phone,omitempty"`
	PhoneVerified bool      `json:"phoneVerified"`
	EmailVerified bool      `json:"emailVerified"`
	Avatar        string    `json:"avatar,omitempty"`
	Hue           int       `json:"hue"`
	HasPassword   bool      `json:"hasPassword"`
	Google        bool      `json:"google"`
	Status        string    `json:"status"`
	CreatedAt     time.Time `json:"createdAt"`
}

func viewOf(acc *Account) accountView {
	return accountView{
		ID:            acc.ID,
		Name:          acc.Name,
		Email:         acc.Email,
		Phone:         acc.Phone,
		PhoneVerified: acc.PhoneVerified,
		EmailVerified: acc.EmailVerified,
		Avatar:        acc.Avatar,
		Hue:           acc.Hue,
		HasPassword:   acc.Password != "",
		Google:        acc.GoogleID != "",
		Status:        acc.Status,
		CreatedAt:     acc.CreatedAt,
	}
}

// ---------------------------------------------------------------- input

var (
	emailShape = regexp.MustCompile(`^[^@\s]+@[^@\s]+\.[^@\s]{2,}$`)
	phoneShape = regexp.MustCompile(`^\+[1-9][0-9]{7,14}$`)
)

func cleanName(raw string) string {
	return strings.Join(strings.Fields(raw), " ")
}

func normEmail(raw string) string {
	return strings.ToLower(strings.TrimSpace(raw))
}

// normPhone takes what a person typed, including spaces, brackets and a
// leading zero, and returns E.164: a plus, then the country code, then the
// number. Two ways of writing one phone have to land on one key, or the same
// number could open two accounts.
func normPhone(raw string, dial string) string {
	local := onlyDigits(raw)
	code := strings.TrimPrefix(dial, "+")
	switch {
	case local == "":
		return ""
	case strings.HasPrefix(local, "00"):
		// The international spelling: 00233 55 123 4567.
		return "+" + strings.TrimPrefix(local, "00")
	case code != "" && strings.HasPrefix(local, code) && len(local) > len(code)+6:
		// They typed the country code themselves, so do not add it twice.
		return "+" + local
	}
	// A local number: drop the trunk zero and put the country code in front.
	local = strings.TrimPrefix(local, "0")
	if local == "" {
		return ""
	}
	return "+" + code + local
}

func passwordProblem(pw string) string {
	if len(pw) < 8 {
		return "Use at least eight characters."
	}
	if len(pw) > 200 {
		return "That is longer than a password needs to be."
	}
	letters, numbers := false, false
	for _, r := range pw {
		switch {
		case r >= '0' && r <= '9':
			numbers = true
		case (r >= 'a' && r <= 'z') || (r >= 'A' && r <= 'Z'):
			letters = true
		}
	}
	if !letters || !numbers {
		return "Mix letters and numbers, so it is not just one thing."
	}
	return ""
}

// findLocked resolves an address or a number to one account. Caller holds the
// lock; the caller also owns the account pointer it gets back.
func (a *Auth) findLocked(identifier string) *Account {
	id := strings.TrimSpace(identifier)
	if id == "" {
		return nil
	}
	if strings.Contains(id, "@") {
		if accID, ok := a.byEmail[normEmail(id)]; ok {
			return a.accounts[accID]
		}
		return nil
	}
	digits := normPhone(id, "+")
	if digits != "" {
		if accID, ok := a.byPhone[digits]; ok {
			return a.accounts[accID]
		}
	}
	// The same number gets written several ways: with the country code, with
	// a trunk zero, or as the local eight digits. Anything short of an exact
	// match is settled on the last nine digits, and only when exactly one
	// account ends that way, so a missing code cannot sign someone into the
	// wrong person's account.
	tail := onlyDigits(id)
	tail = strings.TrimPrefix(tail, "0")
	if len(tail) < 7 {
		return nil
	}
	if len(tail) > 9 {
		tail = tail[len(tail)-9:]
	}
	var found *Account
	for phone, accID := range a.byPhone {
		if strings.HasSuffix(phone, tail) {
			if found != nil {
				return nil
			}
			found = a.accounts[accID]
		}
	}
	return found
}

func onlyDigits(raw string) string {
	var out strings.Builder
	for _, r := range raw {
		if r >= '0' && r <= '9' {
			out.WriteRune(r)
		}
	}
	return out.String()
}

func hueFor(name string) int {
	sum := 0
	for _, r := range name {
		sum = (sum*31 + int(r)) % 360
	}
	return sum
}
