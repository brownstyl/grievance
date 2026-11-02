// Shared community feed.
//
// Every post lives here, visible to everyone who opens the app. A post is what
// a person writes on the main feed — a memory, a vent, a request. Comments and
// candles belong to a post, and the whole list is saved alongside the room
// state so a restart does not lose what anyone wrote.
//
// Per-user state (saved, hidden, blocked) stays on the device. The server only
// knows that a post exists, who wrote it, and how many candles it holds.
package main

import (
	"net/http"
	"sort"
	"strings"
	"time"
)

// ---------------------------------------------------------------- types

type MediaItem struct {
	ID        string `json:"id"`
	Kind      string `json:"kind"`
	URI       string `json:"uri"`
	Width     int    `json:"width,omitempty"`
	Height    int    `json:"height,omitempty"`
	Overlay   string `json:"overlay,omitempty"`
	OverlayAt string `json:"overlayAt,omitempty"`
	Duration  int    `json:"duration,omitempty"`
}

type MusicTrack struct {
	ID          string `json:"id"`
	Title       string `json:"title"`
	Artist      string `json:"artist"`
	ArtworkURL  string `json:"artworkUrl,omitempty"`
	PreviewURL  string `json:"previewUrl,omitempty"`
	ExternalURL string `json:"externalUrl,omitempty"`
	Provider    string `json:"provider"`
	Preview     bool   `json:"preview,omitempty"`
}

type FeedComment struct {
	ID        string `json:"id"`
	AuthorID  string `json:"authorId"`
	Body      string `json:"body"`
	CreatedAt string `json:"createdAt"`
	ParentID  string `json:"parentId,omitempty"`
	LoveCount int    `json:"loveCount"`
	// Who loved this comment, so toggling is idempotent.
	Lovers map[string]bool `json:"-"`
}

// feedCommentJSON is the on-disk shape that includes the lovers set.
type feedCommentJSON struct {
	FeedComment
	Lovers map[string]bool `json:"lovers,omitempty"`
}

type FeedPost struct {
	ID          string        `json:"id"`
	AuthorID    string        `json:"authorId"`
	AuthorName  string        `json:"authorName"`
	AuthorHue   int           `json:"authorHue"`
	Intent      string        `json:"intent"`
	Body        string        `json:"body"`
	ChildName   string        `json:"childName,omitempty"`
	CircleID    string        `json:"circleId,omitempty"`
	Media       []MediaItem   `json:"media,omitempty"`
	Music       *MusicTrack   `json:"music,omitempty"`
	CreatedAt   string        `json:"createdAt"`
	EditedAt    string        `json:"editedAt,omitempty"`
	CandleCount int           `json:"candleCount"`
	Comments    []*FeedComment `json:"comments"`
	// Who lit a candle, so toggling is idempotent. Not sent to the client.
	Candlers map[string]bool `json:"-"`
}

// feedPostJSON is the on-disk shape that includes the candlers and comment lovers.
type feedPostJSON struct {
	ID          string             `json:"id"`
	AuthorID    string             `json:"authorId"`
	AuthorName  string             `json:"authorName"`
	AuthorHue   int                `json:"authorHue"`
	Intent      string             `json:"intent"`
	Body        string             `json:"body"`
	ChildName   string             `json:"childName,omitempty"`
	CircleID    string             `json:"circleId,omitempty"`
	Media       []MediaItem        `json:"media,omitempty"`
	Music       *MusicTrack        `json:"music,omitempty"`
	CreatedAt   string             `json:"createdAt"`
	EditedAt    string             `json:"editedAt,omitempty"`
	CandleCount int                `json:"candleCount"`
	Candlers    map[string]bool    `json:"candlers,omitempty"`
	Comments    []*feedCommentJSON `json:"comments,omitempty"`
}

// ---------------------------------------------------------------- per-user view

// postView returns a copy of the post personalised for one reader: the candle
// is shown as lit when that reader has lit it, and each comment carries their
// love state.
func postView(p *FeedPost, viewer string) map[string]any {
	comments := make([]map[string]any, 0, len(p.Comments))
	for _, cm := range p.Comments {
		comments = append(comments, map[string]any{
			"id":        cm.ID,
			"authorId":  cm.AuthorID,
			"body":      cm.Body,
			"createdAt": cm.CreatedAt,
			"parentId":  cm.ParentID,
			"loveCount": cm.LoveCount,
			"loved":     cm.Lovers[viewer],
		})
	}
	return map[string]any{
		"id":          p.ID,
		"authorId":    p.AuthorID,
		"authorName":  p.AuthorName,
		"authorHue":   p.AuthorHue,
		"intent":      p.Intent,
		"body":        p.Body,
		"childName":   p.ChildName,
		"circleId":    p.CircleID,
		"media":       p.Media,
		"music":       p.Music,
		"createdAt":   p.CreatedAt,
		"editedAt":    p.EditedAt,
		"candleCount": p.CandleCount,
		"candled":     p.Candlers[viewer],
		"comments":    comments,
		"saved":       false,
		"hidden":      false,
	}
}

// ---------------------------------------------------------------- serialisation

func (p *FeedPost) toJSON() feedPostJSON {
	coms := make([]*feedCommentJSON, 0, len(p.Comments))
	for _, cm := range p.Comments {
		coms = append(coms, &feedCommentJSON{FeedComment: *cm, Lovers: cm.Lovers})
	}
	return feedPostJSON{
		ID:          p.ID,
		AuthorID:    p.AuthorID,
		AuthorName:  p.AuthorName,
		AuthorHue:   p.AuthorHue,
		Intent:      p.Intent,
		Body:        p.Body,
		ChildName:   p.ChildName,
		CircleID:    p.CircleID,
		Media:       p.Media,
		Music:       p.Music,
		CreatedAt:   p.CreatedAt,
		EditedAt:    p.EditedAt,
		CandleCount: p.CandleCount,
		Candlers:    p.Candlers,
		Comments:    coms,
	}
}

func feedPostFromJSON(j feedPostJSON) *FeedPost {
	candlers := j.Candlers
	if candlers == nil {
		candlers = map[string]bool{}
	}
	coms := make([]*FeedComment, 0, len(j.Comments))
	for _, cj := range j.Comments {
		lovers := cj.Lovers
		if lovers == nil {
			lovers = map[string]bool{}
		}
		cm := cj.FeedComment
		cm.Lovers = lovers
		coms = append(coms, &cm)
	}
	return &FeedPost{
		ID:          j.ID,
		AuthorID:    j.AuthorID,
		AuthorName:  j.AuthorName,
		AuthorHue:   j.AuthorHue,
		Intent:      j.Intent,
		Body:        j.Body,
		ChildName:   j.ChildName,
		CircleID:    j.CircleID,
		Media:       j.Media,
		Music:       j.Music,
		CreatedAt:   j.CreatedAt,
		EditedAt:    j.EditedAt,
		CandleCount: j.CandleCount,
		Candlers:    candlers,
		Comments:    coms,
	}
}

// ---------------------------------------------------------------- handlers

// listPosts returns the community feed for one reader.
func (h *Hub) listPosts(w http.ResponseWriter, r *http.Request) {
	viewer := r.URL.Query().Get("user")
	h.mu.Lock()
	views := make([]map[string]any, 0, len(h.posts))
	for _, p := range h.posts {
		views = append(views, postView(p, viewer))
	}
	h.mu.Unlock()
	jsonResp(w, http.StatusOK, map[string]any{"posts": views})
}

type createPostReq struct {
	AuthorID   string      `json:"authorId"`
	AuthorName string      `json:"authorName"`
	AuthorHue  int         `json:"authorHue"`
	Intent     string      `json:"intent"`
	Body       string      `json:"body"`
	ChildName  string      `json:"childName,omitempty"`
	CircleID   string      `json:"circleId,omitempty"`
	Media      []MediaItem `json:"media,omitempty"`
	Music      *MusicTrack `json:"music,omitempty"`
}

func (h *Hub) createPost(w http.ResponseWriter, r *http.Request) {
	var req createPostReq
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "cannot read that")
		return
	}
	body := strings.TrimSpace(req.Body)
	if body == "" && len(req.Media) == 0 {
		fail(w, http.StatusBadRequest, "a post needs words or something to look at")
		return
	}
	if req.AuthorID == "" {
		fail(w, http.StatusBadRequest, "a post needs an author")
		return
	}
	validIntents := map[string]bool{"vent": true, "advice": true, "distraction": true, "sit": true, "remember": true}
	if !validIntents[req.Intent] {
		fail(w, http.StatusBadRequest, "unknown intent")
		return
	}

	post := &FeedPost{
		ID:          newID("p"),
		AuthorID:    req.AuthorID,
		AuthorName:  req.AuthorName,
		AuthorHue:   req.AuthorHue,
		Intent:      req.Intent,
		Body:        body,
		ChildName:   req.ChildName,
		CircleID:    req.CircleID,
		Media:       req.Media,
		Music:       req.Music,
		CreatedAt:   time.Now().UTC().Format(time.RFC3339),
		CandleCount: 0,
		Candlers:    map[string]bool{},
		Comments:    []*FeedComment{},
	}

	h.mu.Lock()
	h.posts = append([]*FeedPost{post}, h.posts...)
	h.dirty = true
	h.mu.Unlock()

	view := postView(post, req.AuthorID)

	// Broadcast the new post to everyone connected.
	h.broadcastAll("post", view)

	jsonResp(w, http.StatusOK, view)
}

type editPostReq struct {
	PostID   string      `json:"postId"`
	AuthorID string      `json:"authorId"`
	Intent   string      `json:"intent,omitempty"`
	Body     string      `json:"body,omitempty"`
	Media    []MediaItem `json:"media,omitempty"`
	Music    *MusicTrack `json:"music,omitempty"`
}

func (h *Hub) editPost(w http.ResponseWriter, r *http.Request) {
	var req editPostReq
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "cannot read that")
		return
	}
	if req.PostID == "" || req.AuthorID == "" {
		fail(w, http.StatusBadRequest, "need a post and an author")
		return
	}

	h.mu.Lock()
	var found *FeedPost
	for _, p := range h.posts {
		if p.ID == req.PostID && p.AuthorID == req.AuthorID {
			found = p
			break
		}
	}
	if found == nil {
		h.mu.Unlock()
		fail(w, http.StatusNotFound, "that post does not exist or is not yours")
		return
	}

	body := strings.TrimSpace(req.Body)
	if body != "" {
		found.Body = body
	}
	if req.Intent != "" {
		found.Intent = req.Intent
	}
	if req.Media != nil {
		found.Media = req.Media
	}
	if req.Music != nil {
		found.Music = req.Music
	}
	found.EditedAt = time.Now().UTC().Format(time.RFC3339)
	h.dirty = true
	view := postView(found, req.AuthorID)
	h.mu.Unlock()

	h.broadcastAll("post", view)
	jsonResp(w, http.StatusOK, view)
}

type deletePostReq struct {
	PostID   string `json:"postId"`
	AuthorID string `json:"authorId"`
}

func (h *Hub) deletePost(w http.ResponseWriter, r *http.Request) {
	var req deletePostReq
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "cannot read that")
		return
	}
	if req.PostID == "" || req.AuthorID == "" {
		fail(w, http.StatusBadRequest, "need a post and an author")
		return
	}

	h.mu.Lock()
	idx := -1
	for i, p := range h.posts {
		if p.ID == req.PostID && p.AuthorID == req.AuthorID {
			idx = i
			break
		}
	}
	if idx == -1 {
		h.mu.Unlock()
		fail(w, http.StatusNotFound, "that post does not exist or is not yours")
		return
	}
	h.posts = append(h.posts[:idx], h.posts[idx+1:]...)
	h.dirty = true
	h.mu.Unlock()

	h.broadcastAll("postDeleted", map[string]string{"postId": req.PostID})
	jsonResp(w, http.StatusOK, map[string]string{"deleted": req.PostID})
}

type candleReq struct {
	PostID string `json:"postId"`
	UserID string `json:"userId"`
}

func (h *Hub) toggleCandle(w http.ResponseWriter, r *http.Request) {
	var req candleReq
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "cannot read that")
		return
	}
	if req.PostID == "" || req.UserID == "" {
		fail(w, http.StatusBadRequest, "need a post and a person")
		return
	}

	h.mu.Lock()
	var found *FeedPost
	for _, p := range h.posts {
		if p.ID == req.PostID {
			found = p
			break
		}
	}
	if found == nil {
		h.mu.Unlock()
		fail(w, http.StatusNotFound, "that post does not exist")
		return
	}

	if found.Candlers[req.UserID] {
		delete(found.Candlers, req.UserID)
		found.CandleCount--
		if found.CandleCount < 0 {
			found.CandleCount = 0
		}
	} else {
		found.Candlers[req.UserID] = true
		found.CandleCount++
	}
	h.dirty = true

	event := map[string]any{
		"postId":      req.PostID,
		"candleCount": found.CandleCount,
		"userId":      req.UserID,
		"candled":     found.Candlers[req.UserID],
	}
	h.mu.Unlock()

	h.broadcastAll("candle", event)
	jsonResp(w, http.StatusOK, event)
}

type commentReq struct {
	PostID   string `json:"postId"`
	AuthorID string `json:"authorId"`
	Body     string `json:"body"`
	ParentID string `json:"parentId,omitempty"`
}

func (h *Hub) addComment(w http.ResponseWriter, r *http.Request) {
	var req commentReq
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "cannot read that")
		return
	}
	body := strings.TrimSpace(req.Body)
	if body == "" || req.PostID == "" || req.AuthorID == "" {
		fail(w, http.StatusBadRequest, "a comment needs words, a post, and an author")
		return
	}

	comment := &FeedComment{
		ID:        newID("cm"),
		AuthorID:  req.AuthorID,
		Body:      body,
		CreatedAt: time.Now().UTC().Format(time.RFC3339),
		ParentID:  req.ParentID,
		LoveCount: 0,
		Lovers:    map[string]bool{},
	}

	h.mu.Lock()
	var found *FeedPost
	for _, p := range h.posts {
		if p.ID == req.PostID {
			found = p
			break
		}
	}
	if found == nil {
		h.mu.Unlock()
		fail(w, http.StatusNotFound, "that post does not exist")
		return
	}
	found.Comments = append(found.Comments, comment)
	h.dirty = true
	h.mu.Unlock()

	event := map[string]any{
		"postId":    req.PostID,
		"id":        comment.ID,
		"authorId":  comment.AuthorID,
		"body":      comment.Body,
		"createdAt": comment.CreatedAt,
		"parentId":  comment.ParentID,
		"loveCount": 0,
		"loved":     false,
	}
	h.broadcastAll("comment", event)
	jsonResp(w, http.StatusOK, event)
}

type loveReq struct {
	PostID    string `json:"postId"`
	CommentID string `json:"commentId"`
	UserID    string `json:"userId"`
}

func (h *Hub) loveComment(w http.ResponseWriter, r *http.Request) {
	var req loveReq
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "cannot read that")
		return
	}
	if req.PostID == "" || req.CommentID == "" || req.UserID == "" {
		fail(w, http.StatusBadRequest, "need a post, a comment, and a person")
		return
	}

	h.mu.Lock()
	var cm *FeedComment
	for _, p := range h.posts {
		if p.ID == req.PostID {
			for _, c := range p.Comments {
				if c.ID == req.CommentID {
					cm = c
					break
				}
			}
			break
		}
	}
	if cm == nil {
		h.mu.Unlock()
		fail(w, http.StatusNotFound, "that comment does not exist")
		return
	}

	if cm.Lovers[req.UserID] {
		delete(cm.Lovers, req.UserID)
		cm.LoveCount--
		if cm.LoveCount < 0 {
			cm.LoveCount = 0
		}
	} else {
		cm.Lovers[req.UserID] = true
		cm.LoveCount++
	}
	h.dirty = true

	event := map[string]any{
		"postId":    req.PostID,
		"commentId": req.CommentID,
		"loveCount": cm.LoveCount,
		"userId":    req.UserID,
		"loved":     cm.Lovers[req.UserID],
	}
	h.mu.Unlock()

	h.broadcastAll("love", event)
	jsonResp(w, http.StatusOK, event)
}

// sortPosts sorts the feed newest first.
func sortPosts(posts []*FeedPost) {
	sort.Slice(posts, func(i, j int) bool {
		return posts[i].CreatedAt > posts[j].CreatedAt
	})
}
