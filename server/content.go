// What a person makes, kept where a lost phone cannot take it.
//
// Every account owns one document: the posts they wrote, the comments and
// replies underneath them, the circles they joined, the rituals they keep, the
// people they follow, and the profile they filled in. Photos are not inside
// this document; they live as files in data/media and the document carries
// their address, so the record stays small enough to write in one breath.
//
// The file is swapped into place with a rename. A save that is interrupted
// leaves the last good copy exactly where it was, and the copy before it stays
// beside the file as .prev for the morning something goes wrong.
package main

import (
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"sync"
	"time"
)

// A generous ceiling for one account's writing. Photos go to /api/media and
// never count against this.
const maxContent = 8 << 20

type contentDoc struct {
	Rev  int             `json:"rev"`
	Kept time.Time       `json:"keptAt"`
	Data json.RawMessage `json:"data"`
}

type contentStore struct {
	mu   sync.Mutex
	dir  string
	docs map[string]*contentDoc
}

func newContentStore() *contentStore {
	return &contentStore{
		dir:  filepath.Join("data", "content"),
		docs: map[string]*contentDoc{},
	}
}

// Account ids are made by this service, but a filename is still built from one,
// so only the alphabet an id is allowed to use gets through.
var ownerShape = regexp.MustCompile(`^[A-Za-z0-9_-]{3,64}$`)

// The owner is already shaped like an id, and Base strips anything that could
// try to walk out of the directory, so a filename can never leave data/content.
func (s *contentStore) path(owner string) string {
	return filepath.Join(s.dir, filepath.Base(owner+".json"))
}

// get answers with the account's document, loading it from disk the first time
// it is asked for. A missing file is not an error: it is a person who has not
// written anything yet.
func (s *contentStore) get(owner string) contentDoc {
	s.mu.Lock()
	defer s.mu.Unlock()

	if doc, ok := s.docs[owner]; ok {
		return *doc
	}

	doc := &contentDoc{Data: json.RawMessage("{}")}
	if raw, err := os.ReadFile(s.path(owner)); err == nil {
		if err := json.Unmarshal(raw, doc); err != nil {
			log.Printf("keeping: %s is unreadable, starting from an empty page: %v", owner, err)
			doc = &contentDoc{Data: json.RawMessage("{}")}
		}
	}
	if len(doc.Data) == 0 {
		doc.Data = json.RawMessage("{}")
	}
	s.docs[owner] = doc
	return *doc
}

// put replaces the document. The revision moves by one on every save, so a
// device can tell whether what it holds is the copy the service last saw.
func (s *contentStore) put(owner string, data json.RawMessage) (contentDoc, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	rev := 1
	if doc, ok := s.docs[owner]; ok && doc.Rev > 0 {
		rev = doc.Rev + 1
	} else if raw, err := os.ReadFile(s.path(owner)); err == nil {
		var onDisk contentDoc
		if json.Unmarshal(raw, &onDisk) == nil && onDisk.Rev > 0 {
			rev = onDisk.Rev + 1
		}
	}

	doc := &contentDoc{Rev: rev, Kept: time.Now().UTC(), Data: data}
	raw, err := json.Marshal(doc)
	if err != nil {
		return contentDoc{}, err
	}

	if err := os.MkdirAll(s.dir, 0o755); err != nil {
		return contentDoc{}, err
	}
	path := s.path(owner)

	// The copy being replaced is kept one step back, before it goes.
	if old, err := os.ReadFile(path); err == nil {
		_ = os.WriteFile(path+".prev", old, 0o644)
	}

	tmp := path + ".tmp"
	if err := os.WriteFile(tmp, raw, 0o644); err != nil {
		return contentDoc{}, err
	}
	if err := os.Rename(tmp, path); err != nil {
		return contentDoc{}, err
	}

	s.docs[owner] = doc
	return *doc, nil
}

// ---------------------------------------------------------------- summaries

// shelfShape is the smallest part of a document the panel needs in order to
// count. Everything else is left unread, which keeps a summary cheap even for
// somebody with years of writing.
type shelfShape struct {
	Posts []struct {
		Comments []json.RawMessage `json:"comments"`
		Media    []struct {
			Kind string `json:"kind"`
		} `json:"media"`
	} `json:"posts"`
}

// stats answers what is on a shelf without handing the shelf over.
func (s *contentStore) stats(owner string) shelfStats {
	doc := s.get(owner)
	out := shelfStats{Rev: doc.Rev, KeptAt: doc.Kept, Bytes: len(doc.Data)}
	if doc.Rev == 0 {
		return out
	}
	out.Exists = true

	var shape shelfShape
	if json.Unmarshal(doc.Data, &shape) == nil {
		out.Posts = len(shape.Posts)
		for _, p := range shape.Posts {
			out.Comments += len(p.Comments)
			for _, m := range p.Media {
				switch m.Kind {
				case "image":
					out.Photos++
				case "video":
					out.Videos++
				}
			}
		}
	}
	return out
}

// A photo is named by the service and remembered as /media/<name>, so the names
// a shelf points at can be read straight out of the document.
var mediaRef = regexp.MustCompile(`/media/([A-Za-z0-9][A-Za-z0-9._-]{0,80})`)

// purge removes a shelf and answers with the media files only that shelf named,
// so the caller can take the photos with the document instead of leaving them
// behind. It is only reached from the panel, when an account is deleted.
func (s *contentStore) purge(owner string) []string {
	doc := s.get(owner)

	names := make([]string, 0, 4)
	seen := map[string]bool{}
	for _, hit := range mediaRef.FindAllStringSubmatch(string(doc.Data), -1) {
		name := filepath.Base(hit[1])
		if name != hit[1] || seen[name] {
			continue
		}
		seen[name] = true
		names = append(names, name)
	}

	path := s.path(owner)
	for _, tail := range []string{"", ".prev", ".tmp"} {
		_ = os.Remove(path + tail)
	}
	s.mu.Lock()
	delete(s.docs, owner)
	s.mu.Unlock()
	return names
}

// ---------------------------------------------------------------- handler

// content is the shelf itself: read what this account kept, or put down what
// it has made since the last time. Only the signed in person can reach their
// own document, and the owner is taken from the key, never from the request.
func (h *Hub) content(w http.ResponseWriter, r *http.Request) {
	acc, _ := h.auth.bearer(r)
	if acc == nil {
		fail(w, http.StatusUnauthorized, "sign in first, then your writing has somewhere to live")
		return
	}
	if !ownerShape.MatchString(acc.ID) {
		fail(w, http.StatusInternalServerError, "this account has no shelf")
		return
	}

	switch r.Method {
	case http.MethodGet:
		doc := h.kept.get(acc.ID)
		jsonResp(w, http.StatusOK, map[string]any{
			"owner":  acc.ID,
			"rev":    doc.Rev,
			"keptAt": doc.Kept,
			"data":   doc.Data,
		})
		return

	case http.MethodPut:
		r.Body = http.MaxBytesReader(w, r.Body, maxContent)
		var in struct {
			Data json.RawMessage `json:"data"`
		}
		if err := decode(r, &in); err != nil {
			fail(w, http.StatusBadRequest, "that arrived in pieces")
			return
		}
		if len(in.Data) == 0 || in.Data[0] != '{' {
			fail(w, http.StatusBadRequest, "what was sent is not a record")
			return
		}
		doc, err := h.kept.put(acc.ID, in.Data)
		if err != nil {
			log.Printf("keeping: could not write %s: %v", acc.ID, err)
			fail(w, http.StatusInternalServerError, "that could not be written down")
			return
		}
		h.activity.record(Event{
			Kind:    "writing.kept",
			Account: acc.ID,
			Name:    acc.Name,
			Detail:  fmt.Sprintf("%d bytes, revision %d", len(in.Data), doc.Rev),
		})
		jsonResp(w, http.StatusOK, map[string]any{
			"rev":    doc.Rev,
			"keptAt": doc.Kept,
			"bytes":  len(in.Data),
		})
		return

	default:
		fail(w, http.StatusMethodNotAllowed, "read it or write it")
	}
}
