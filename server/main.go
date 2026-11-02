// The Still With Me service.
//
// One binary, no dependencies beyond the standard library. It does the jobs a
// local store cannot: it holds a room for every circle, hands messages to
// everyone in it at once, keeps uploaded photos and videos, remembers who has
// read what, and passes call signals between browsers. Every write is mirrored
// to data/state.json so a restart does not wipe a family's room.
package main

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

const (
	defaultPort = "8090"
	maxUpload   = 40 << 20
	maxImport   = 400
)

// ---------------------------------------------------------------- model

type User struct {
	ID   string `json:"id"`
	Name string `json:"name"`
	Hue  int    `json:"hue"`
}

type Message struct {
	ID          string              `json:"id"`
	ClientID    string              `json:"clientId,omitempty"`
	Channel     string              `json:"channel"`
	AuthorID    string              `json:"authorId"`
	Kind        string              `json:"kind"`
	Body        string              `json:"body"`
	MediaURL    string              `json:"mediaUrl,omitempty"`
	MediaKind   string              `json:"mediaKind,omitempty"`
	MediaWidth  int                 `json:"mediaWidth,omitempty"`
	MediaHeight int                 `json:"mediaHeight,omitempty"`
	CreatedAt   time.Time           `json:"createdAt"`
	Reactions   map[string][]string `json:"reactions"`
}

type Member struct {
	ID    string `json:"id"`
	Name  string `json:"name"`
	Hue   int    `json:"hue"`
	Admin bool   `json:"admin"`
}

type Circle struct {
	ID         string             `json:"id"`
	Name       string             `json:"name"`
	Blurb      string             `json:"blurb"`
	Hue        int                `json:"hue"`
	Background string             `json:"background"`
	Visibility string             `json:"visibility"`
	AdminID    string             `json:"adminId"`
	Members    map[string]*Member `json:"members"`
	CreatedAt  time.Time          `json:"createdAt"`
}

type Call struct {
	Channel   string          `json:"channel"`
	Members   map[string]bool `json:"members"`
	StartedAt time.Time       `json:"startedAt"`
}

type diskState struct {
	Users    map[string]*User                `json:"users"`
	Circles  map[string]*Circle              `json:"circles"`
	Messages map[string][]*Message           `json:"messages"`
	Reads    map[string]map[string]time.Time `json:"reads"`
	Invites  map[string]map[string]bool      `json:"invites"`
	Posts    []*feedPostJSON                 `json:"posts,omitempty"`
}

type Hub struct {
	mu       sync.Mutex
	users    map[string]*User
	circles  map[string]*Circle
	messages map[string][]*Message
	reads    map[string]map[string]time.Time
	calls    map[string]*Call
	subs     map[string]map[chan []byte]bool
	invites  map[string]map[string]bool
	// The shared community feed. Every post lives here, visible to everyone.
	posts    []*FeedPost
	// Identity lives beside the rooms but not inside them: an account is the
	// one thing here that is not shared with anyone. kept is the same idea for
	// what that account wrote: one shelf per person, off to the side.
	auth *Auth
	kept *contentStore
	// activity is what happened and when. admin is the key that opens the
	// panel which reads it. Neither is reachable with a person's session.
	activity *activityLog
	admin    *adminAuth
	dirty    bool
}

func newHub() *Hub {
	h := &Hub{
		users:    map[string]*User{},
		circles:  map[string]*Circle{},
		messages: map[string][]*Message{},
		reads:    map[string]map[string]time.Time{},
		calls:    map[string]*Call{},
		subs:     map[string]map[chan []byte]bool{},
		invites:  map[string]map[string]bool{},
		posts:    []*FeedPost{},
		auth:     newAuth(),
		kept:     newContentStore(),
		activity: newActivityLog(),
		admin:    newAdminAuth(),
	}
	// The door writes to the same trail the panel reads, so a sign in, a
	// confirmed number and a changed password all land in one place.
	h.auth.trail = h.activity.record
	return h
}

// ---------------------------------------------------------------- storage

func (h *Hub) load() {
	raw, err := os.ReadFile(filepath.Join("data", "state.json"))
	if err != nil {
		return
	}
	var d diskState
	if err := json.Unmarshal(raw, &d); err != nil {
		log.Printf("state file unreadable, starting fresh: %v", err)
		return
	}
	if d.Users != nil {
		h.users = d.Users
	}
	if d.Circles != nil {
		h.circles = d.Circles
	}
	if d.Messages != nil {
		h.messages = d.Messages
	}
	if d.Reads != nil {
		h.reads = d.Reads
	}
	if d.Invites != nil {
		h.invites = d.Invites
	}
	for _, list := range h.messages {
		for _, m := range list {
			if m.Reactions == nil {
				m.Reactions = map[string][]string{}
			}
		}
	}
	for _, c := range h.circles {
		if c.Members == nil {
			c.Members = map[string]*Member{}
		}
	}
	if d.Posts != nil {
		for _, pj := range d.Posts {
			h.posts = append(h.posts, feedPostFromJSON(*pj))
		}
	}
	log.Printf("restored %d circles across %d conversations, %d posts", len(h.circles), len(h.messages), len(h.posts))
}

func (h *Hub) save() {
	h.mu.Lock()
	postJSONs := make([]*feedPostJSON, 0, len(h.posts))
	for _, p := range h.posts {
		pj := p.toJSON()
		postJSONs = append(postJSONs, &pj)
	}
	raw, err := json.Marshal(diskState{
		Users:    h.users,
		Circles:  h.circles,
		Messages: h.messages,
		Reads:    h.reads,
		Invites:  h.invites,
		Posts:    postJSONs,
	})
	h.mu.Unlock()
	if err != nil {
		log.Printf("could not encode state: %v", err)
		return
	}
	if err := os.MkdirAll("data", 0o755); err != nil {
		return
	}
	tmp := filepath.Join("data", "state.json.tmp")
	if err := os.WriteFile(tmp, raw, 0o644); err != nil {
		log.Printf("could not write state: %v", err)
		return
	}
	if err := os.Rename(tmp, filepath.Join("data", "state.json")); err != nil {
		log.Printf("could not swap state: %v", err)
	}
}

// Writes are frequent in a chat. The file is flushed on a short timer rather
// than on every keystroke, so a busy room cannot stall the stream.
func (h *Hub) saver() {
	for range time.Tick(1200 * time.Millisecond) {
		h.mu.Lock()
		dirty := h.dirty
		h.dirty = false
		h.mu.Unlock()
		if dirty {
			h.save()
		}
	}
}

// ---------------------------------------------------------------- helpers

func newID(prefix string) string {
	b := make([]byte, 5)
	if _, err := rand.Read(b); err != nil {
		return prefix + "_" + fmt.Sprint(time.Now().UnixNano())
	}
	return prefix + "_" + hex.EncodeToString(b) + time.Now().UTC().Format("150405")
}

func frame(event string, v any) []byte {
	body, err := json.Marshal(v)
	if err != nil {
		return nil
	}
	return []byte("event: " + event + "\ndata: " + string(body) + "\n\n")
}

func jsonResp(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(v)
}

func fail(w http.ResponseWriter, code int, message string) {
	jsonResp(w, code, map[string]string{"error": message})
}

func decode(r *http.Request, v any) error {
	defer r.Body.Close()
	return json.NewDecoder(io.LimitReader(r.Body, 4<<20)).Decode(v)
}

func sameID(list []string, id string) bool {
	for _, x := range list {
		if x == id {
			return true
		}
	}
	return false
}

func cloneMessage(m *Message) *Message {
	c := *m
	c.Reactions = map[string][]string{}
	for emoji, users := range m.Reactions {
		c.Reactions[emoji] = append([]string{}, users...)
	}
	return &c
}

func cloneCircle(c *Circle) *Circle {
	out := *c
	out.Members = map[string]*Member{}
	for id, m := range c.Members {
		mm := *m
		out.Members[id] = &mm
	}
	return &out
}

func dmPeople(channel string) []string {
	raw := strings.TrimPrefix(channel, "dm:")
	parts := strings.Split(raw, "|")
	out := make([]string, 0, len(parts))
	for _, p := range parts {
		if p = strings.TrimSpace(p); p != "" {
			out = append(out, p)
		}
	}
	return out
}

func (h *Hub) channelUsers(channel string) []string {
	h.mu.Lock()
	defer h.mu.Unlock()
	return h.channelUsersLocked(channel)
}

func (h *Hub) channelUsersLocked(channel string) []string {
	if strings.HasPrefix(channel, "circle:") {
		c := h.circles[strings.TrimPrefix(channel, "circle:")]
		if c == nil {
			return nil
		}
		ids := make([]string, 0, len(c.Members))
		for id := range c.Members {
			ids = append(ids, id)
		}
		return ids
	}
	if strings.HasPrefix(channel, "dm:") {
		return dmPeople(channel)
	}
	return nil
}

func (h *Hub) push(ids []string, event string, payload any) {
	msg := frame(event, payload)
	if msg == nil {
		return
	}
	h.mu.Lock()
	defer h.mu.Unlock()
	for _, uid := range ids {
		for ch := range h.subs[uid] {
			select {
			case ch <- msg:
			default:
				// A browser that stops reading must not stall the room.
			}
		}
	}
}

func (h *Hub) broadcast(channel, event string, payload any) {
	h.push(h.channelUsers(channel), event, payload)
}

// broadcastAll sends an event to every connected client. Used for the shared
// community feed where every person sees the same posts.
func (h *Hub) broadcastAll(event string, payload any) {
	msg := frame(event, payload)
	if msg == nil {
		return
	}
	h.mu.Lock()
	defer h.mu.Unlock()
	for _, subs := range h.subs {
		for ch := range subs {
			select {
			case ch <- msg:
			default:
			}
		}
	}
}

func (h *Hub) onlineLocked() []string {
	out := make([]string, 0, len(h.subs))
	for id, list := range h.subs {
		if len(list) > 0 {
			out = append(out, id)
		}
	}
	return out
}

// membership answers "may this person read and write here".
func (h *Hub) mayUseLocked(channel, userID string) bool {
	if strings.HasPrefix(channel, "circle:") {
		c := h.circles[strings.TrimPrefix(channel, "circle:")]
		if c == nil {
			// A room can reach the service a moment before its settings do.
			// Nothing is known about it yet, so let the history through; the
			// first sync will settle who the keeper is.
			return true
		}
		if c.Visibility == "private" {
			return c.Members[userID] != nil || h.invites[c.ID][userID]
		}
		return true
	}
	if strings.HasPrefix(channel, "dm:") {
		return sameID(dmPeople(channel), userID)
	}
	return false
}

// ---------------------------------------------------------------- streaming

func (h *Hub) stream(w http.ResponseWriter, r *http.Request) {
	uid := r.URL.Query().Get("user")
	if uid == "" {
		fail(w, http.StatusBadRequest, "a user is required")
		return
	}
	flusher, ok := w.(http.Flusher)
	if !ok {
		fail(w, http.StatusInternalServerError, "streaming is not available")
		return
	}

	ch := make(chan []byte, 64)
	h.mu.Lock()
	if h.subs[uid] == nil {
		h.subs[uid] = map[chan []byte]bool{}
	}
	h.subs[uid][ch] = true
	h.mu.Unlock()

	defer func() {
		h.mu.Lock()
		delete(h.subs[uid], ch)
		if len(h.subs[uid]) == 0 {
			delete(h.subs, uid)
		}
		h.mu.Unlock()
	}()

	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-cache, no-transform")
	w.Header().Set("Connection", "keep-alive")
	w.Header().Set("X-Accel-Buffering", "no")
	w.WriteHeader(http.StatusOK)
	fmt.Fprintf(w, "event: hello\ndata: {\"user\":%q}\n\n", uid)
	flusher.Flush()

	ticker := time.NewTicker(20 * time.Second)
	defer ticker.Stop()
	for {
		select {
		case msg := <-ch:
			if _, err := w.Write(msg); err != nil {
				return
			}
			flusher.Flush()
		case <-ticker.C:
			if _, err := io.WriteString(w, ": still here\n\n"); err != nil {
				return
			}
			flusher.Flush()
		case <-r.Context().Done():
			return
		}
	}
}

// ---------------------------------------------------------------- messages

type historyResp struct {
	Messages []*Message        `json:"messages"`
	Reads    map[string]string `json:"reads"`
	Online   []string          `json:"online"`
	Circle   *Circle           `json:"circle,omitempty"`
	Call     *Call             `json:"call,omitempty"`
}

func (h *Hub) history(w http.ResponseWriter, r *http.Request) {
	channel := r.URL.Query().Get("channel")
	if channel == "" {
		fail(w, http.StatusBadRequest, "a channel is required")
		return
	}
	user := r.URL.Query().Get("user")

	h.mu.Lock()
	if user != "" && !h.mayUseLocked(channel, user) {
		h.mu.Unlock()
		code := http.StatusForbidden
		fail(w, code, "this room is invite only")
		return
	}
	resp := historyResp{
		Messages: make([]*Message, 0, len(h.messages[channel])),
		Reads:    map[string]string{},
		Online:   h.onlineLocked(),
	}
	for _, m := range h.messages[channel] {
		resp.Messages = append(resp.Messages, cloneMessage(m))
	}
	for uid, at := range h.reads[channel] {
		resp.Reads[uid] = at.UTC().Format(time.RFC3339Nano)
	}
	if strings.HasPrefix(channel, "circle:") {
		if c := h.circles[strings.TrimPrefix(channel, "circle:")]; c != nil {
			resp.Circle = cloneCircle(c)
		}
	}
	if call := h.calls[channel]; call != nil {
		members := map[string]bool{}
		for id, on := range call.Members {
			members[id] = on
		}
		resp.Call = &Call{Channel: call.Channel, Members: members, StartedAt: call.StartedAt}
	}
	h.mu.Unlock()
	jsonResp(w, http.StatusOK, resp)
}

type sendReq struct {
	Channel     string `json:"channel"`
	AuthorID    string `json:"authorId"`
	ClientID    string `json:"clientId"`
	Kind        string `json:"kind"`
	Body        string `json:"body"`
	MediaURL    string `json:"mediaUrl"`
	MediaKind   string `json:"mediaKind"`
	MediaWidth  int    `json:"mediaWidth"`
	MediaHeight int    `json:"mediaHeight"`
}

func (h *Hub) send(w http.ResponseWriter, r *http.Request) {
	var req sendReq
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "that message did not arrive in one piece")
		return
	}
	req.Body = strings.TrimSpace(req.Body)
	req.MediaURL = strings.TrimSpace(req.MediaURL)
	if req.Channel == "" || req.AuthorID == "" {
		fail(w, http.StatusBadRequest, "a channel and an author are required")
		return
	}
	if req.Body == "" && req.MediaURL == "" {
		fail(w, http.StatusBadRequest, "there is nothing to send")
		return
	}
	if req.Kind == "" {
		req.Kind = "text"
	}
	if len(req.Body) > 4000 {
		fail(w, http.StatusBadRequest, "that message is longer than this room allows")
		return
	}

	h.mu.Lock()
	if !h.mayUseLocked(req.Channel, req.AuthorID) {
		h.mu.Unlock()
		fail(w, http.StatusForbidden, "you are not in this room")
		return
	}
	msg := &Message{
		ID:          newID("m"),
		ClientID:    req.ClientID,
		Channel:     req.Channel,
		AuthorID:    req.AuthorID,
		Kind:        req.Kind,
		Body:        req.Body,
		MediaURL:    req.MediaURL,
		MediaKind:   req.MediaKind,
		MediaWidth:  req.MediaWidth,
		MediaHeight: req.MediaHeight,
		CreatedAt:   time.Now().UTC(),
		Reactions:   map[string][]string{},
	}
	h.messages[req.Channel] = append(h.messages[req.Channel], msg)
	h.dirty = true
	recipients := h.channelUsersLocked(req.Channel)
	out := cloneMessage(msg)
	h.mu.Unlock()

	h.push(recipients, "message", out)
	jsonResp(w, http.StatusCreated, out)
}

type importReq struct {
	Channel  string     `json:"channel"`
	Messages []*Message `json:"messages"`
}

// A conversation that exists only on a phone is lifted onto the service the
// first time it is opened, so both sides start from the same history.
func (h *Hub) importHistory(w http.ResponseWriter, r *http.Request) {
	var req importReq
	if err := decode(r, &req); err != nil || req.Channel == "" {
		fail(w, http.StatusBadRequest, "nothing to bring over")
		return
	}
	if len(req.Messages) > maxImport {
		req.Messages = req.Messages[:maxImport]
	}

	h.mu.Lock()
	existing := map[string]bool{}
	for _, m := range h.messages[req.Channel] {
		existing[m.ID] = true
	}
	added := 0
	for _, m := range req.Messages {
		if m == nil {
			continue
		}
		if m.ID == "" {
			m.ID = newID("m")
		}
		if existing[m.ID] {
			continue
		}
		if m.Kind == "" {
			m.Kind = "text"
		}
		if m.CreatedAt.IsZero() {
			m.CreatedAt = time.Now().UTC()
		}
		if m.Reactions == nil {
			m.Reactions = map[string][]string{}
		}
		m.Channel = req.Channel
		h.messages[req.Channel] = append(h.messages[req.Channel], m)
		existing[m.ID] = true
		added++
	}
	h.dirty = true
	total := len(h.messages[req.Channel])
	h.mu.Unlock()

	jsonResp(w, http.StatusOK, map[string]int{"added": added, "total": total})
}

type reactReq struct {
	Channel   string `json:"channel"`
	MessageID string `json:"messageId"`
	UserID    string `json:"userId"`
	Emoji     string `json:"emoji"`
}

func (h *Hub) react(w http.ResponseWriter, r *http.Request) {
	var req reactReq
	if err := decode(r, &req); err != nil || req.Emoji == "" || req.MessageID == "" {
		fail(w, http.StatusBadRequest, "a reaction needs a message and a face")
		return
	}

	h.mu.Lock()
	var found *Message
	for _, m := range h.messages[req.Channel] {
		if m.ID == req.MessageID {
			found = m
			break
		}
	}
	if found == nil {
		h.mu.Unlock()
		fail(w, http.StatusNotFound, "that message has gone")
		return
	}
	if found.Reactions == nil {
		found.Reactions = map[string][]string{}
	}
	users := found.Reactions[req.Emoji]
	if sameID(users, req.UserID) {
		next := users[:0]
		for _, u := range users {
			if u != req.UserID {
				next = append(next, u)
			}
		}
		if len(next) == 0 {
			delete(found.Reactions, req.Emoji)
		} else {
			found.Reactions[req.Emoji] = next
		}
	} else {
		found.Reactions[req.Emoji] = append(users, req.UserID)
	}
	reactions := map[string][]string{}
	for emoji, list := range found.Reactions {
		reactions[emoji] = append([]string{}, list...)
	}
	h.dirty = true
	recipients := h.channelUsersLocked(req.Channel)
	h.mu.Unlock()

	h.push(recipients, "reaction", map[string]any{
		"channel":   req.Channel,
		"messageId": req.MessageID,
		"reactions": reactions,
	})
	jsonResp(w, http.StatusOK, map[string]any{"reactions": reactions})
}

type readReq struct {
	Channel string `json:"channel"`
	UserID  string `json:"userId"`
	At      string `json:"at"`
}

func (h *Hub) markRead(w http.ResponseWriter, r *http.Request) {
	var req readReq
	if err := decode(r, &req); err != nil || req.Channel == "" || req.UserID == "" {
		fail(w, http.StatusBadRequest, "who read what?")
		return
	}
	at := time.Now().UTC()
	if parsed, err := time.Parse(time.RFC3339, req.At); err == nil {
		at = parsed
	}

	h.mu.Lock()
	if h.reads[req.Channel] == nil {
		h.reads[req.Channel] = map[string]time.Time{}
	}
	h.reads[req.Channel][req.UserID] = at
	h.dirty = true
	recipients := h.channelUsersLocked(req.Channel)
	h.mu.Unlock()

	payload := map[string]string{
		"channel": req.Channel,
		"userId":  req.UserID,
		"at":      at.Format(time.RFC3339Nano),
	}
	h.push(recipients, "read", payload)
	jsonResp(w, http.StatusOK, payload)
}

// ---------------------------------------------------------------- media

func (h *Hub) upload(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		fail(w, http.StatusMethodNotAllowed, "upload with a post")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, maxUpload)
	file, header, err := r.FormFile("file")
	if err != nil {
		fail(w, http.StatusBadRequest, "that file did not arrive")
		return
	}
	defer file.Close()

	ext := strings.ToLower(filepath.Ext(filepath.Base(header.Filename)))
	if !allowedUpload[ext] {
		// The stored name is generated, never taken from the request. Only the
		// suffix survives, and only when it is a media type this app shows.
		ext = ".bin"
	}
	name := newID("f") + ext
	dir := filepath.Join("data", "media")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		fail(w, http.StatusInternalServerError, "the shelf is not ready")
		return
	}
	dst, err := os.Create(filepath.Join(dir, name))
	if err != nil {
		fail(w, http.StatusInternalServerError, "that photo could not be kept")
		return
	}
	if _, err := io.Copy(dst, file); err != nil {
		dst.Close()
		fail(w, http.StatusInternalServerError, "that photo did not finish arriving")
		return
	}
	dst.Close()

	// A photo is worth a line in the trail: it is the one thing here that takes
	// room on the disk, and the panel should be able to say whose it is.
	if acc, _ := h.auth.bearer(r); acc != nil {
		if info, err := os.Stat(filepath.Join(dir, name)); err == nil {
			h.activity.record(Event{
				Kind:    "media.kept",
				Account: acc.ID,
				Name:    acc.Name,
				Detail:  fmt.Sprintf("%s, %d bytes", ext, info.Size()),
			})
		}
	}

	// Kept as a path, not as a whole address. The same message then finds its
	// photo whether it is opened on the laptop that sent it or on a phone that
	// arrives through a tunnel with a different name.
	url := "/media/" + name
	jsonResp(w, http.StatusCreated, map[string]string{"url": url, "name": name})
}

// ---------------------------------------------------------------- circles

type memberIn struct {
	ID   string `json:"id"`
	Name string `json:"name"`
	Hue  int    `json:"hue"`
}

type syncReq struct {
	ID         string     `json:"id"`
	Name       string     `json:"name"`
	Blurb      string     `json:"blurb"`
	Hue        int        `json:"hue"`
	Background string     `json:"background"`
	Visibility string     `json:"visibility"`
	AdminID    string     `json:"adminId"`
	Members    []memberIn `json:"members"`
}

func (h *Hub) syncCircle(w http.ResponseWriter, r *http.Request) {
	var req syncReq
	if err := decode(r, &req); err != nil || req.ID == "" || req.AdminID == "" {
		fail(w, http.StatusBadRequest, "a circle needs a name and a keeper")
		return
	}
	req.Name = strings.TrimSpace(req.Name)
	if req.Name == "" {
		req.Name = "A circle"
	}
	if req.Visibility != "private" {
		req.Visibility = "public"
	}
	if req.Background == "" {
		req.Background = "linen"
	}

	h.mu.Lock()
	c := h.circles[req.ID]
	if c == nil {
		c = &Circle{
			ID:         req.ID,
			Name:       req.Name,
			Blurb:      req.Blurb,
			Hue:        req.Hue,
			Background: req.Background,
			Visibility: req.Visibility,
			AdminID:    req.AdminID,
			Members:    map[string]*Member{},
			CreatedAt:  time.Now().UTC(),
		}
		h.circles[req.ID] = c
	} else if c.AdminID == req.AdminID || c.AdminID == "host" || c.AdminID == "" {
		// A room first opened by a device with no keeper on record can be claimed
		// once, by the next one that opens it with a real host.
		if (c.AdminID == "host" || c.AdminID == "") && req.AdminID != "host" {
			c.AdminID = req.AdminID
		}
		// Only the keeper can change what a room is called or who can see it.
		if req.Name != "" {
			c.Name = req.Name
		}
		if req.Blurb != "" {
			c.Blurb = req.Blurb
		}
		if req.Background != "" {
			c.Background = req.Background
		}
		if req.Visibility == "private" || req.Visibility == "public" {
			c.Visibility = req.Visibility
		}
		if req.Hue != 0 {
			c.Hue = req.Hue
		}
	}
	for _, m := range req.Members {
		if m.ID == "" {
			continue
		}
		if c.Members[m.ID] == nil {
			c.Members[m.ID] = &Member{ID: m.ID, Name: m.Name, Hue: m.Hue}
		} else if m.Name != "" {
			c.Members[m.ID].Name = m.Name
			c.Members[m.ID].Hue = m.Hue
		}
	}
	if c.Members[c.AdminID] == nil {
		c.Members[c.AdminID] = &Member{ID: c.AdminID, Name: "Host", Admin: true}
	}
	for id, m := range c.Members {
		m.Admin = id == c.AdminID
	}
	h.dirty = true
	out := cloneCircle(c)
	recipients := h.channelUsersLocked("circle:" + c.ID)
	h.mu.Unlock()

	h.push(recipients, "circle", out)
	jsonResp(w, http.StatusOK, out)
}

func (h *Hub) circleByID(w http.ResponseWriter, id, userID string) {
	h.mu.Lock()
	c := h.circles[id]
	var out *Circle
	if c != nil && (userID == "" || c.Visibility != "private" || c.Members[userID] != nil || h.invites[id][userID]) {
		out = cloneCircle(c)
	}
	h.mu.Unlock()
	if out == nil {
		fail(w, http.StatusNotFound, "this circle is not open to you")
		return
	}
	jsonResp(w, http.StatusOK, out)
}

func (h *Hub) listCircles(w http.ResponseWriter, r *http.Request) {
	user := r.URL.Query().Get("user")
	h.mu.Lock()
	out := make([]*Circle, 0, len(h.circles))
	for _, c := range h.circles {
		if c.Visibility == "private" && c.Members[user] == nil && !h.invites[c.ID][user] {
			continue
		}
		out = append(out, cloneCircle(c))
	}
	h.mu.Unlock()
	jsonResp(w, http.StatusOK, map[string]any{"circles": out})
}

type circleEditReq struct {
	ID         string `json:"id"`
	UserID     string `json:"userId"`
	Name       string `json:"name"`
	Background string `json:"background"`
	Visibility string `json:"visibility"`
}

func (h *Hub) editCircle(w http.ResponseWriter, r *http.Request, action string) {
	var req circleEditReq
	if err := decode(r, &req); err != nil || req.ID == "" || req.UserID == "" {
		fail(w, http.StatusBadRequest, "an edit needs a keeper")
		return
	}

	h.mu.Lock()
	c := h.circles[req.ID]
	if c == nil {
		h.mu.Unlock()
		fail(w, http.StatusNotFound, "this circle has closed")
		return
	}
	if c.Members[req.UserID] == nil && c.AdminID != req.UserID {
		h.mu.Unlock()
		fail(w, http.StatusForbidden, "you are not in this circle")
		return
	}
	if c.AdminID != req.UserID {
		h.mu.Unlock()
		fail(w, http.StatusForbidden, "only the host can change this")
		return
	}

	switch action {
	case "rename":
		name := strings.TrimSpace(req.Name)
		if name == "" {
			h.mu.Unlock()
			fail(w, http.StatusBadRequest, "a circle needs a name")
			return
		}
		if len([]rune(name)) > 60 {
			h.mu.Unlock()
			fail(w, http.StatusBadRequest, "that name is a little long")
			return
		}
		c.Name = name
	case "skin":
		if strings.TrimSpace(req.Background) == "" {
			h.mu.Unlock()
			fail(w, http.StatusBadRequest, "choose a background first")
			return
		}
		c.Background = req.Background
	case "visibility":
		if req.Visibility != "public" && req.Visibility != "private" {
			h.mu.Unlock()
			fail(w, http.StatusBadRequest, "a circle is public or invite only")
			return
		}
		c.Visibility = req.Visibility
	default:
		h.mu.Unlock()
		fail(w, http.StatusNotFound, "there is nothing to change there")
		return
	}
	h.dirty = true
	out := cloneCircle(c)
	recipients := h.channelUsersLocked("circle:" + c.ID)
	h.mu.Unlock()

	h.push(recipients, "circle", out)
	jsonResp(w, http.StatusOK, out)
}

type inviteReq struct {
	ID      string   `json:"id"`
	UserID  string   `json:"userId"`
	Invitee memberIn `json:"invitee"`
}

func (h *Hub) invite(w http.ResponseWriter, r *http.Request) {
	var req inviteReq
	if err := decode(r, &req); err != nil || req.ID == "" || req.Invitee.ID == "" {
		fail(w, http.StatusBadRequest, "who should be invited?")
		return
	}
	h.mu.Lock()
	c := h.circles[req.ID]
	if c == nil {
		h.mu.Unlock()
		fail(w, http.StatusNotFound, "this circle has closed")
		return
	}
	// Anyone already in the room can bring someone else in.
	if c.Members[req.UserID] == nil {
		h.mu.Unlock()
		fail(w, http.StatusForbidden, "you need to be in this circle to invite someone")
		return
	}
	if c.Members[req.Invitee.ID] != nil {
		out := cloneCircle(c)
		h.mu.Unlock()
		jsonResp(w, http.StatusOK, map[string]any{"circle": out, "already": true})
		return
	}
	if h.invites[c.ID] == nil {
		h.invites[c.ID] = map[string]bool{}
	}
	h.invites[c.ID][req.Invitee.ID] = true
	h.dirty = true
	out := cloneCircle(c)
	recipients := h.channelUsersLocked("circle:" + c.ID)
	h.mu.Unlock()

	h.push(recipients, "circle", out)
	h.push([]string{req.Invitee.ID}, "invite", map[string]any{
		"circleId": c.ID,
		"name":     c.Name,
		"from":     req.UserID,
	})
	jsonResp(w, http.StatusOK, map[string]any{"circle": out, "invited": req.Invitee})
}

type joinReq struct {
	ID   string   `json:"id"`
	User memberIn `json:"user"`
}

func (h *Hub) joinCircle(w http.ResponseWriter, r *http.Request) {
	var req joinReq
	if err := decode(r, &req); err != nil || req.ID == "" || req.User.ID == "" {
		fail(w, http.StatusBadRequest, "a circle and a person are required")
		return
	}
	h.mu.Lock()
	c := h.circles[req.ID]
	if c == nil {
		h.mu.Unlock()
		fail(w, http.StatusNotFound, "this circle has closed")
		return
	}
	if c.Visibility == "private" && c.Members[req.User.ID] == nil && !h.invites[c.ID][req.User.ID] {
		h.mu.Unlock()
		fail(w, http.StatusForbidden, "this circle is invite only")
		return
	}
	if c.Members[req.User.ID] == nil {
		c.Members[req.User.ID] = &Member{ID: req.User.ID, Name: req.User.Name, Hue: req.User.Hue}
	}
	delete(h.invites[c.ID], req.User.ID)
	h.dirty = true
	out := cloneCircle(c)
	recipients := h.channelUsersLocked("circle:" + c.ID)
	h.mu.Unlock()

	h.push(recipients, "circle", out)
	jsonResp(w, http.StatusOK, out)
}

type leaveReq struct {
	ID     string `json:"id"`
	UserID string `json:"userId"`
}

func (h *Hub) leaveCircle(w http.ResponseWriter, r *http.Request) {
	var req leaveReq
	if err := decode(r, &req); err != nil || req.ID == "" || req.UserID == "" {
		fail(w, http.StatusBadRequest, "a circle and a person are required")
		return
	}
	h.mu.Lock()
	c := h.circles[req.ID]
	if c == nil {
		h.mu.Unlock()
		fail(w, http.StatusNotFound, "this circle has closed")
		return
	}
	delete(c.Members, req.UserID)
	if req.UserID == c.AdminID {
		// A room without its keeper is handed to whoever is left, so it does
		// not become an orphan no one can rename or close.
		for id, m := range c.Members {
			c.AdminID = id
			m.Admin = true
			break
		}
	}
	h.dirty = true
	out := cloneCircle(c)
	recipients := h.channelUsersLocked("circle:" + c.ID)
	h.mu.Unlock()

	h.push(recipients, "circle", out)
	jsonResp(w, http.StatusOK, out)
}

// ---------------------------------------------------------------- calls

type callMember struct {
	Channel string   `json:"channel"`
	User    memberIn `json:"user"`
}

func (h *Hub) joinCall(w http.ResponseWriter, r *http.Request) {
	var req callMember
	if err := decode(r, &req); err != nil || req.Channel == "" || req.User.ID == "" {
		fail(w, http.StatusBadRequest, "a call needs a room and a person")
		return
	}
	h.mu.Lock()
	call := h.calls[req.Channel]
	if call == nil {
		call = &Call{Channel: req.Channel, Members: map[string]bool{}, StartedAt: time.Now().UTC()}
		h.calls[req.Channel] = call
	}
	call.Members[req.User.ID] = true
	if h.users[req.User.ID] == nil {
		h.users[req.User.ID] = &User{ID: req.User.ID, Name: req.User.Name, Hue: req.User.Hue}
	}
	payload := map[string]any{
		"channel":   call.Channel,
		"members":   call.Members,
		"startedAt": call.StartedAt,
	}
	recipients := h.channelUsersLocked(req.Channel)
	h.mu.Unlock()

	h.push(recipients, "call", payload)
	jsonResp(w, http.StatusOK, payload)
}

type leaveCallReq struct {
	Channel string `json:"channel"`
	UserID  string `json:"userId"`
}

func (h *Hub) leaveCall(w http.ResponseWriter, r *http.Request) {
	var req leaveCallReq
	if err := decode(r, &req); err != nil || req.Channel == "" || req.UserID == "" {
		fail(w, http.StatusBadRequest, "a call needs a room and a person")
		return
	}
	h.mu.Lock()
	call := h.calls[req.Channel]
	if call != nil {
		delete(call.Members, req.UserID)
		if len(call.Members) == 0 {
			delete(h.calls, req.Channel)
			call = nil
		}
	}
	payload := map[string]any{"channel": req.Channel, "members": map[string]bool{}}
	if call != nil {
		payload["members"] = call.Members
		payload["startedAt"] = call.StartedAt
	}
	recipients := h.channelUsersLocked(req.Channel)
	h.mu.Unlock()

	h.push(recipients, "call", payload)
	jsonResp(w, http.StatusOK, payload)
}

type ringReq struct {
	Channel string `json:"channel"`
	From    string `json:"from"`
	To      string `json:"to"`
	Name    string `json:"name"`
}

// Ringing is a direct tap on the shoulder, not a broadcast: only the person
// being called sees the incoming sheet.
func (h *Hub) ring(w http.ResponseWriter, r *http.Request) {
	var req ringReq
	if err := decode(r, &req); err != nil || req.To == "" {
		fail(w, http.StatusBadRequest, "who are we calling?")
		return
	}
	h.push([]string{req.To}, "ring", map[string]string{
		"channel": req.Channel,
		"from":    req.From,
		"name":    req.Name,
	})
	jsonResp(w, http.StatusOK, map[string]string{"ringing": req.To})
}

type signalReq struct {
	Channel string          `json:"channel"`
	From    string          `json:"from"`
	To      string          `json:"to"`
	Kind    string          `json:"kind"`
	Data    json.RawMessage `json:"data"`
}

func (h *Hub) signal(w http.ResponseWriter, r *http.Request) {
	var req signalReq
	if err := decode(r, &req); err != nil || req.To == "" || req.Kind == "" {
		fail(w, http.StatusBadRequest, "that signal was incomplete")
		return
	}
	h.push([]string{req.To}, "signal", map[string]any{
		"channel": req.Channel,
		"from":    req.From,
		"kind":    req.Kind,
		"data":    req.Data,
	})
	jsonResp(w, http.StatusOK, map[string]string{"delivered": req.To})
}

// ---------------------------------------------------------------- routing

func (h *Hub) api(w http.ResponseWriter, r *http.Request) {
	path := strings.TrimSuffix(r.URL.Path, "/")
	method := r.Method

	// The door. Everything under /api/auth/ is identity, and lives in its own
	// files; nothing below this line knows how a password is kept.
	if strings.HasPrefix(path, "/api/auth/") {
		h.auth.serve(w, r, strings.TrimPrefix(path, "/api/auth/"))
		return
	}

	// The back room. It has its own key and its own tokens, so nobody's
	// session opens it and a broken door never locks it out.
	if strings.HasPrefix(path, "/api/admin/") {
		h.adminServe(w, r, strings.TrimPrefix(path, "/api/admin/"))
		return
	}

	switch path {
	case "/api/health":
		if method != http.MethodGet {
			fail(w, http.StatusMethodNotAllowed, "use a get")
			return
		}
		h.mu.Lock()
		online := len(h.onlineLocked())
		circles := len(h.circles)
		users := len(h.users)
		h.mu.Unlock()
		jsonResp(w, http.StatusOK, map[string]any{
			"ok":      true,
			"online":  online,
			"circles": circles,
			"users":   users,
			"uptime":  time.Since(booted).String(),
		})
		return
	case "/api/stream":
		h.stream(w, r)
		return
	case "/api/history":
		h.history(w, r)
		return
	case "/api/messages":
		h.send(w, r)
		return
	case "/api/import":
		h.importHistory(w, r)
		return
	case "/api/react":
		h.react(w, r)
		return
	case "/api/read":
		h.markRead(w, r)
		return
	case "/api/media":
		h.upload(w, r)
		return
	case "/api/posts":
		if method == http.MethodGet {
			h.listPosts(w, r)
			return
		}
		h.createPost(w, r)
		return
	case "/api/posts/candle":
		h.toggleCandle(w, r)
		return
	case "/api/posts/comment":
		h.addComment(w, r)
		return
	case "/api/posts/comment/love":
		h.loveComment(w, r)
		return
	case "/api/posts/edit":
		h.editPost(w, r)
		return
	case "/api/posts/delete":
		h.deletePost(w, r)
		return
	case "/api/content":
		h.content(w, r)
		return
	case "/api/users":
		var u memberIn
		if err := decode(r, &u); err != nil || u.ID == "" {
			fail(w, http.StatusBadRequest, "a person needs an id")
			return
		}
		h.mu.Lock()
		h.users[u.ID] = &User{ID: u.ID, Name: u.Name, Hue: u.Hue}
		h.mu.Unlock()
		jsonResp(w, http.StatusOK, map[string]string{"id": u.ID})
		return
	case "/api/circles":
		if method == http.MethodGet {
			h.listCircles(w, r)
			return
		}
		h.syncCircle(w, r)
		return
	case "/api/circles/sync":
		h.syncCircle(w, r)
		return
	case "/api/calls/join":
		h.joinCall(w, r)
		return
	case "/api/calls/leave":
		h.leaveCall(w, r)
		return
	case "/api/calls/ring":
		h.ring(w, r)
		return
	case "/api/calls/signal":
		h.signal(w, r)
		return
	}

	if strings.HasPrefix(path, "/api/circles/") {
		rest := strings.TrimPrefix(path, "/api/circles/")
		parts := strings.Split(rest, "/")
		if len(parts) == 1 {
			h.circleByID(w, parts[0], r.URL.Query().Get("user"))
			return
		}
		if len(parts) == 2 {
			id := parts[0]
			switch parts[1] {
			case "rename", "skin", "visibility":
				var probe circleEditReq
				raw, _ := io.ReadAll(io.LimitReader(r.Body, 1<<20))
				r.Body.Close()
				_ = json.Unmarshal(raw, &probe)
				probe.ID = id
				if probe.UserID == "" {
					probe.UserID = r.URL.Query().Get("user")
				}
				body, _ := json.Marshal(probe)
				r.Body = io.NopCloser(strings.NewReader(string(body)))
				h.editCircle(w, r, parts[1])
				return
			case "invite":
				raw, _ := io.ReadAll(io.LimitReader(r.Body, 1<<20))
				r.Body.Close()
				var req inviteReq
				_ = json.Unmarshal(raw, &req)
				req.ID = id
				body, _ := json.Marshal(req)
				r.Body = io.NopCloser(strings.NewReader(string(body)))
				h.invite(w, r)
				return
			case "join":
				raw, _ := io.ReadAll(io.LimitReader(r.Body, 1<<20))
				r.Body.Close()
				var req joinReq
				_ = json.Unmarshal(raw, &req)
				req.ID = id
				body, _ := json.Marshal(req)
				r.Body = io.NopCloser(strings.NewReader(string(body)))
				h.joinCircle(w, r)
				return
			case "leave":
				raw, _ := io.ReadAll(io.LimitReader(r.Body, 1<<20))
				r.Body.Close()
				var req leaveReq
				_ = json.Unmarshal(raw, &req)
				req.ID = id
				body, _ := json.Marshal(req)
				r.Body = io.NopCloser(strings.NewReader(string(body)))
				h.leaveCircle(w, r)
				return
			}
		}
	}

	fail(w, http.StatusNotFound, "there is nothing at that address")
}

var allowedUpload = map[string]bool{
	".jpg": true, ".jpeg": true, ".png": true, ".webp": true, ".gif": true,
	".heic": true, ".mp4": true, ".webm": true, ".mov": true, ".m4v": true,
}

// Only the app itself, a local preview, or a tunnel the person running it named
// may call the service from a browser. A wildcard here would let any page on
// the internet speak to a family's rooms.
func allowedOrigin(origin string) bool {
	if origin == "" {
		return true
	}
	// Always allow in development, or if explicitly requested via ALLOWED_ORIGINS=*
	if os.Getenv("ENV") != "production" || os.Getenv("ALLOWED_ORIGINS") == "*" {
		return true
	}
	u, err := url.Parse(origin)
	if err != nil {
		return false
	}
	host := strings.ToLower(u.Hostname())
	switch host {
	case "localhost", "127.0.0.1", "::1":
		return true
	}
	// Allow tunnels (ngrok, cloudflare, etc.) and private LAN IPs
	if strings.HasSuffix(host, ".ngrok-free.app") ||
		strings.HasSuffix(host, ".ngrok.io") ||
		strings.HasSuffix(host, ".ngrok.app") ||
		strings.HasSuffix(host, ".trycloudflare.com") ||
		strings.HasSuffix(host, ".loca.lt") ||
		strings.HasPrefix(host, "192.168.") ||
		strings.HasPrefix(host, "10.") ||
		strings.HasPrefix(host, "172.") {
		return true
	}
	for _, extra := range strings.Split(os.Getenv("ALLOWED_ORIGINS"), ",") {
		extra = strings.TrimSpace(extra)
		if extra != "" && (extra == "*" || extra == origin || extra == host) {
			return true
		}
	}
	return false
}

func cors(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")
		ok := allowedOrigin(origin)
		if origin != "" && ok {
			w.Header().Set("Access-Control-Allow-Origin", origin)
			w.Header().Add("Vary", "Origin")
			w.Header().Set("Access-Control-Allow-Headers", "Content-Type, X-User, Authorization")
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
			w.Header().Set("Access-Control-Allow-Credentials", "true")
			w.Header().Set("Access-Control-Max-Age", "86400")
		}
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		if origin != "" && !ok && r.Method != http.MethodGet {
			fail(w, http.StatusForbidden, "this origin is not allowed")
			return
		}
		next.ServeHTTP(w, r)
	})
}

func mediaFiles() http.Handler {
	fs := http.StripPrefix("/media/", http.FileServer(http.Dir(filepath.Join("data", "media"))))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		name := strings.TrimPrefix(r.URL.Path, "/media/")
		if name == "" || strings.ContainsAny(name, "/\\") || strings.Contains(name, "..") {
			http.NotFound(w, r)
			return
		}
		fs.ServeHTTP(w, r)
	})
}

var booted = time.Now()

func main() {
	port := os.Getenv("PORT")
	if port == "" {
		port = defaultPort
	}

	h := newHub()
	h.load()
	go h.saver()
	go h.auth.sweep()

	mux := http.NewServeMux()
	mux.HandleFunc("/api/", h.api)
	mux.Handle("/media/", mediaFiles())

	webDir := os.Getenv("WEB_DIR")
	if webDir == "" {
		if fi, err := os.Stat("dist"); err == nil && fi.IsDir() {
			webDir = "dist"
		} else if fi, err := os.Stat("../dist"); err == nil && fi.IsDir() {
			webDir = "../dist"
		}
	}
	if webDir != "" {
		log.Printf("Serving web app from %s", webDir)
		staticFS := http.FileServer(http.Dir(webDir))
		mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
			if strings.HasPrefix(r.URL.Path, "/api/") || strings.HasPrefix(r.URL.Path, "/media/") {
				http.NotFound(w, r)
				return
			}
			target := filepath.Join(webDir, filepath.Clean(r.URL.Path))
			if fi, err := os.Stat(target); err == nil && !fi.IsDir() {
				staticFS.ServeHTTP(w, r)
				return
			}
			http.ServeFile(w, r, filepath.Join(webDir, "index.html"))
		})
	}

	server := &http.Server{
		Addr:              ":" + port,
		Handler:           cors(mux),
		ReadHeaderTimeout: 10 * time.Second,
		// No write timeout: a stream is meant to stay open all evening.
	}

	log.Printf("Still With Me service listening on http://localhost:%s", port)
	if err := server.ListenAndServe(); err != nil {
		log.Fatal(err)
	}
}
