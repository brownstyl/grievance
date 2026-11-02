// The door: every route under /api/auth lives here.
//
// The shape of each answer is the same from every route, so the screen can be
// written once: a thing that worked, or {"error": "...", "field": "..."} with
// the field named, which is what lets the form point at the line that is wrong
// instead of printing a line above the button.
package main

import (
	"errors"
	"net/http"
	"strings"
	"time"
)

type sessionResp struct {
	Token     string      `json:"token"`
	ExpiresAt time.Time   `json:"expiresAt"`
	Account   accountView `json:"account"`
}

func authErr(w http.ResponseWriter, status int, message, field string) {
	jsonResp(w, status, map[string]any{"error": message, "field": field})
}

func deviceOf(r *http.Request) string {
	ua := r.UserAgent()
	if len(ua) > 120 {
		ua = ua[:120]
	}
	return ua
}

// serve is the switchboard. It is reached only for paths that start with
// /api/auth/, and the prefix has already been trimmed.
func (a *Auth) serve(w http.ResponseWriter, r *http.Request, path string) {
	switch path {
	case "config":
		a.config(w, r)
	case "signup":
		a.signup(w, r)
	case "verify":
		a.verify(w, r)
	case "resend":
		a.resend(w, r)
	case "login":
		a.login(w, r)
	case "password/forgot":
		a.forgot(w, r)
	case "password/reset":
		a.reset(w, r)
	case "google":
		a.googleSignIn(w, r)
	case "me":
		a.me(w, r)
	case "logout":
		a.logout(w, r)
	default:
		authErr(w, http.StatusNotFound, "There is nothing at that address.", "")
	}
}

// config tells the screen what this deployment can do. It is public because
// the Google client id is public by design, and because the form has to know
// whether to draw the Google button at all.
func (a *Auth) config(w http.ResponseWriter, r *http.Request) {
	jsonResp(w, http.StatusOK, map[string]any{
		"googleClientId": a.google.clientID,
		"googleReady":    a.google.clientID != "" && a.google.jwksURL != "",
		"smsReady":       a.sms.enabled,
		// True when a code has to be shown on screen because no SMS line is
		// connected yet. The screen says so plainly rather than pretending.
		"codesOnScreen": !a.sms.enabled,
		"sessionDays":   int(sessionTTL.Hours() / 24),
	})
}

// ---------------------------------------------------------------- sign up

type signupReq struct {
	Name     string `json:"name"`
	Email    string `json:"email"`
	Phone    string `json:"phone"`
	Dial     string `json:"dial"`
	Password string `json:"password"`
}

func (a *Auth) signup(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		authErr(w, http.StatusMethodNotAllowed, "Use a post.", "")
		return
	}
	var in signupReq
	if err := decode(r, &in); err != nil {
		authErr(w, http.StatusBadRequest, "That did not arrive in one piece.", "")
		return
	}

	name := cleanName(in.Name)
	email := normEmail(in.Email)
	phone := normPhone(in.Phone, in.Dial)

	switch {
	case len([]rune(name)) < 2:
		authErr(w, http.StatusBadRequest, "Tell us what to call you.", "name")
		return
	case len([]rune(name)) > 40:
		authErr(w, http.StatusBadRequest, "That name is a little long.", "name")
		return
	case !emailShape.MatchString(email) || len(email) > 254:
		authErr(w, http.StatusBadRequest, "That email address is not quite right.", "email")
		return
	case !phoneShape.MatchString(phone):
		authErr(w, http.StatusBadRequest, "That number does not look complete.", "phone")
		return
	default:
		if problem := passwordProblem(in.Password); problem != "" {
			authErr(w, http.StatusBadRequest, problem, "password")
			return
		}
	}

	a.mu.Lock()
	// UNIQUE, email: one address, one account. The lookup and the insert are
	// in the same lock, so two taps at once cannot both pass.
	if id, ok := a.byEmail[email]; ok {
		if other := a.accounts[id]; other != nil && !stillPending(other, email, phone, in.Password) {
			a.mu.Unlock()
			authErr(w, http.StatusConflict,
				"There is already an account with that email. Sign in instead.", "email")
			return
		}
	}
	// UNIQUE, phone: one number, one account.
	if id, ok := a.byPhone[phone]; ok {
		if other := a.accounts[id]; other != nil && !stillPending(other, email, phone, in.Password) {
			a.mu.Unlock()
			authErr(w, http.StatusConflict,
				"That number is already on another account.", "phone")
			return
		}
	}

	now := time.Now().UTC()
	acc := a.accounts[a.byEmail[email]]
	fresh := acc == nil
	if acc == nil {
		acc = &Account{
			ID:        newID("u"),
			Hue:       hueFor(name),
			Status:    "pending",
			CreatedAt: now,
		}
		a.accounts[acc.ID] = acc
	}
	acc.Name = name
	acc.Email = email
	acc.Phone = phone
	acc.Password = hashPassword(in.Password)
	acc.LastSeen = now
	a.byEmail[email] = acc.ID
	a.byPhone[phone] = acc.ID
	a.dirty = true
	a.mu.Unlock()
	a.persist()

	// A half made account is written down too: the panel should see somebody
	// who started and stopped, and not only the ones who finished.
	if fresh {
		a.note("account.created", acc, "a new account was made, the number is not confirmed yet", deviceOf(r))
	}

	view, err := a.startCode(acc, "signup")
	if err != nil {
		// The account exists and is unproven. Saying so is better than a
		// silent failure: the same details can be entered again in an hour.
		authErr(w, http.StatusTooManyRequests, err.Error(), "phone")
		return
	}
	jsonResp(w, http.StatusCreated, map[string]any{
		"challenge": view,
		"account":   viewOf(acc),
	})
}

// stillPending answers whether a half made account may be taken up again by
// the same person: same address, same number, same password, and a number that
// was never proved. Anything else is someone else's account, including a second
// tap in the same instant that used a different password.
func stillPending(other *Account, email, phone, password string) bool {
	return other.Status == "pending" &&
		!other.PhoneVerified &&
		other.Email == email &&
		other.Phone == phone &&
		other.Password != "" &&
		checkPassword(other.Password, password)
}

// ---------------------------------------------------------------- verify

type codeReq struct {
	ChallengeID string `json:"challengeId"`
	Code        string `json:"code"`
	Device      string `json:"device"`
}

func (a *Auth) verify(w http.ResponseWriter, r *http.Request) {
	var in codeReq
	if err := decode(r, &in); err != nil || in.ChallengeID == "" {
		authErr(w, http.StatusBadRequest, "That code did not arrive.", "code")
		return
	}
	ch, err := a.takeCode(in.ChallengeID, in.Code)
	if err != nil {
		if errors.Is(err, errNoCode) {
			authErr(w, http.StatusGone, "That code has expired. Send a new one.", "code")
			return
		}
		authErr(w, http.StatusBadRequest, "That code is not right. Check the six digits.", "code")
		return
	}
	if ch.Purpose == "reset" {
		authErr(w, http.StatusBadRequest, "That code is for a password reset, not a sign in.", "code")
		return
	}

	a.mu.Lock()
	acc := a.accounts[ch.AccountID]
	if acc == nil {
		a.mu.Unlock()
		authErr(w, http.StatusNotFound, "That account has gone.", "")
		return
	}
	acc.PhoneVerified = true
	acc.Status = "active"
	acc.LastSeen = time.Now().UTC()
	a.dirty = true
	a.mu.Unlock()

	token, sess := a.newSession(acc, deviceOf(r))
	a.note("account.verified", acc, "the number was confirmed", deviceOf(r))
	a.note("session.opened", acc, "signed in after confirming the number", deviceOf(r))
	jsonResp(w, http.StatusOK, sessionResp{
		Token:     token,
		ExpiresAt: sess.ExpiresAt,
		Account:   viewOf(acc),
	})
}

func (a *Auth) resend(w http.ResponseWriter, r *http.Request) {
	var in codeReq
	if err := decode(r, &in); err != nil || in.ChallengeID == "" {
		authErr(w, http.StatusBadRequest, "Send which code again?", "")
		return
	}

	a.mu.Lock()
	ch := a.challenges[in.ChallengeID]
	if ch == nil {
		a.mu.Unlock()
		authErr(w, http.StatusGone, "That request has expired. Start again.", "")
		return
	}
	if wait := time.Until(ch.SentAt.Add(codeCooldown)); wait > 0 {
		a.mu.Unlock()
		authErr(w, http.StatusTooManyRequests, "Give it a moment before asking again.", "")
		return
	}
	purpose := ch.Purpose
	acc := a.accounts[ch.AccountID]
	a.mu.Unlock()

	if acc == nil {
		authErr(w, http.StatusNotFound, "That account has gone.", "")
		return
	}
	view, err := a.startCode(acc, purpose)
	if err != nil {
		authErr(w, http.StatusTooManyRequests, err.Error(), "phone")
		return
	}
	jsonResp(w, http.StatusOK, map[string]any{"challenge": view})
}

// ---------------------------------------------------------------- sign in

type loginReq struct {
	Identifier string `json:"identifier"`
	Password   string `json:"password"`
}

func (a *Auth) login(w http.ResponseWriter, r *http.Request) {
	var in loginReq
	if err := decode(r, &in); err != nil {
		authErr(w, http.StatusBadRequest, "That did not arrive in one piece.", "")
		return
	}
	id := strings.TrimSpace(in.Identifier)
	if id == "" {
		authErr(w, http.StatusBadRequest, "Your email or number, first.", "identifier")
		return
	}
	if in.Password == "" {
		authErr(w, http.StatusBadRequest, "Your password, too.", "password")
		return
	}

	a.mu.Lock()
	acc := a.findLocked(id)
	var stored string
	if acc != nil {
		stored = acc.Password
	}
	a.mu.Unlock()

	if acc == nil {
		burnPassword(in.Password)
		authErr(w, http.StatusUnauthorized,
			"No account with that email or number. Create one instead.", "identifier")
		return
	}
	if stored == "" {
		// Made through Google, so there is no password to check.
		authErr(w, http.StatusConflict,
			"That account signs in with Google. Use Continue with Google.", "identifier")
		return
	}
	if !checkPassword(stored, in.Password) {
		authErr(w, http.StatusUnauthorized, "That password is not right.", "password")
		return
	}

	// A paused account keeps its account but not the door. Saying which it is
	// matters: somebody paused should know to ask, not to keep retyping.
	if acc.Status == "suspended" || acc.Status == "paused" {
		a.note("account.refused", acc, "a paused account tried to sign in", deviceOf(r))
		authErr(w, http.StatusForbidden,
			"This account is paused. Write to whoever looks after this place.", "identifier")
		return
	}

	// A number that was never confirmed no longer holds the door shut. The
	// password is the proof now; the panel still sees the number as unconfirmed
	// and can confirm it by hand when it matters.
	if acc.Status == "pending" {
		a.mu.Lock()
		acc.Status = "active"
		a.dirty = true
		a.mu.Unlock()
	}

	token, sess := a.newSession(acc, deviceOf(r))
	a.note("session.opened", acc, "signed in with a password", deviceOf(r))
	jsonResp(w, http.StatusOK, sessionResp{
		Token:     token,
		ExpiresAt: sess.ExpiresAt,
		Account:   viewOf(acc),
	})
}

// ---------------------------------------------------------------- forgotten

// forgot sends the code to the number on the account, never to the address
// that was typed, so someone who knows an email cannot redirect a reset.
func (a *Auth) forgot(w http.ResponseWriter, r *http.Request) {
	var in loginReq
	if err := decode(r, &in); err != nil {
		authErr(w, http.StatusBadRequest, "That did not arrive in one piece.", "")
		return
	}
	id := strings.TrimSpace(in.Identifier)
	if id == "" {
		authErr(w, http.StatusBadRequest, "Your email or number, first.", "identifier")
		return
	}

	a.mu.Lock()
	acc := a.findLocked(id)
	a.mu.Unlock()
	if acc == nil {
		authErr(w, http.StatusNotFound,
			"We could not find an account with that. Check it, or create one.", "identifier")
		return
	}
	if acc.Phone == "" {
		authErr(w, http.StatusConflict,
			"That account has no number on it. Sign in with Google instead.", "identifier")
		return
	}

	view, err := a.startCode(acc, "reset")
	if err != nil {
		authErr(w, http.StatusTooManyRequests, err.Error(), "identifier")
		return
	}
	jsonResp(w, http.StatusOK, map[string]any{"challenge": view})
}

type resetReq struct {
	ChallengeID string `json:"challengeId"`
	Code        string `json:"code"`
	Password    string `json:"password"`
}

func (a *Auth) reset(w http.ResponseWriter, r *http.Request) {
	var in resetReq
	if err := decode(r, &in); err != nil || in.ChallengeID == "" {
		authErr(w, http.StatusBadRequest, "That request did not arrive.", "")
		return
	}
	if problem := passwordProblem(in.Password); problem != "" {
		authErr(w, http.StatusBadRequest, problem, "password")
		return
	}
	ch, err := a.takeCode(in.ChallengeID, in.Code)
	if err != nil {
		if errors.Is(err, errNoCode) {
			authErr(w, http.StatusGone, "That code has expired. Send a new one.", "code")
			return
		}
		authErr(w, http.StatusBadRequest, "That code is not right. Check the six digits.", "code")
		return
	}
	if ch.Purpose != "reset" {
		authErr(w, http.StatusBadRequest, "That code is for signing in, not for a reset.", "code")
		return
	}

	a.mu.Lock()
	acc := a.accounts[ch.AccountID]
	if acc == nil {
		a.mu.Unlock()
		authErr(w, http.StatusNotFound, "That account has gone.", "")
		return
	}
	acc.Password = hashPassword(in.Password)
	acc.PhoneVerified = true
	if acc.Status == "pending" {
		acc.Status = "active"
	}
	a.dirty = true
	a.mu.Unlock()

	// A new password signs the other devices out: if someone else had the old
	// one, they do not keep the door.
	a.revokeAll(acc.ID)
	token, sess := a.newSession(acc, deviceOf(r))
	a.note("account.password", acc, "the password was reset with a code, other devices ended", deviceOf(r))
	a.note("session.opened", acc, "signed in after a reset", deviceOf(r))
	jsonResp(w, http.StatusOK, sessionResp{
		Token:     token,
		ExpiresAt: sess.ExpiresAt,
		Account:   viewOf(acc),
	})
}

// ---------------------------------------------------------------- google

func (a *Auth) googleSignIn(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Credential string `json:"credential"`
	}
	if err := decode(r, &in); err != nil || strings.TrimSpace(in.Credential) == "" {
		authErr(w, http.StatusBadRequest,
			"Google did not send a credential. Try again.", "")
		return
	}
	if a.google.clientID == "" {
		authErr(w, http.StatusServiceUnavailable,
			"Google sign in is not switched on yet.", "")
		return
	}

	claims, err := a.google.verify(r.Context(), in.Credential)
	if err != nil {
		authErr(w, http.StatusUnauthorized,
			"Google could not confirm that account. Try again.", "")
		return
	}
	email := normEmail(claims.Email)
	if email == "" {
		authErr(w, http.StatusBadRequest, "That Google account has no email on it.", "")
		return
	}

	a.mu.Lock()
	var acc *Account
	if id, ok := a.byGoogle[claims.Sub]; ok {
		acc = a.accounts[id]
	}
	if acc == nil {
		if id, ok := a.byEmail[email]; ok {
			// UNIQUE, email: an existing account keeps its one address and
			// gains the Google door, rather than a second account appearing.
			acc = a.accounts[id]
		}
	}
	created := false
	if acc == nil {
		name := cleanName(claims.Name)
		if name == "" {
			name = strings.SplitN(email, "@", 2)[0]
		}
		acc = &Account{
			ID:            newID("u"),
			Name:          name,
			Email:         email,
			EmailVerified: true,
			GoogleID:      claims.Sub,
			Hue:           hueFor(name),
			Status:        "active",
			CreatedAt:     time.Now().UTC(),
		}
		a.accounts[acc.ID] = acc
		a.byEmail[email] = acc.ID
		created = true
	}
	if acc.GoogleID == "" {
		acc.GoogleID = claims.Sub
	}
	a.byGoogle[claims.Sub] = acc.ID
	if claims.Picture != "" && acc.Avatar == "" {
		acc.Avatar = claims.Picture
	}
	if acc.Status == "pending" {
		acc.Status = "active"
	}
	acc.EmailVerified = true
	acc.LastSeen = time.Now().UTC()
	a.dirty = true
	a.mu.Unlock()
	a.persist()

	if acc.Status == "suspended" || acc.Status == "paused" {
		a.note("account.refused", acc, "a paused account tried to sign in with Google", deviceOf(r))
		authErr(w, http.StatusForbidden,
			"This account is paused. Write to whoever looks after this place.", "identifier")
		return
	}

	token, sess := a.newSession(acc, deviceOf(r))
	if created {
		a.note("account.created", acc, "a new account was made through Google", deviceOf(r))
	}
	a.note("session.opened", acc, "signed in with Google", deviceOf(r))
	jsonResp(w, http.StatusOK, map[string]any{
		"token":     token,
		"expiresAt": sess.ExpiresAt,
		"account":   viewOf(acc),
		"created":   created,
	})
}

// ---------------------------------------------------------------- session

func (a *Auth) me(w http.ResponseWriter, r *http.Request) {
	acc, sess := a.bearer(r)
	if acc == nil {
		authErr(w, http.StatusUnauthorized, "That session has ended. Sign in again.", "")
		return
	}
	jsonResp(w, http.StatusOK, map[string]any{
		"account":   viewOf(acc),
		"expiresAt": sess.ExpiresAt,
	})
}

func (a *Auth) logout(w http.ResponseWriter, r *http.Request) {
	acc, sess := a.bearer(r)
	if sess == nil {
		// Signing out of a session that is already gone is still success.
		w.WriteHeader(http.StatusNoContent)
		return
	}
	a.mu.Lock()
	delete(a.sessions, sess.TokenHash)
	a.dirty = true
	a.mu.Unlock()
	a.persist()
	a.note("session.closed", acc, "signed out", deviceOf(r))
	w.WriteHeader(http.StatusNoContent)
}
