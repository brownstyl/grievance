// What happened here, in the order it happened.
//
// The shelf in data/content holds what each person made. This holds the trail
// of how they came and went: who opened an account, who signed in, when their
// writing was last kept, what came in as a photo, and what the person looking
// after the room changed. One line of JSON per event, appended and never
// rewritten, so a crash in the middle costs at most the last line.
//
// The file is also the source of truth for the panel: it is read once at
// startup into memory, and every new event is added to both.
package main

import (
	"bufio"
	"encoding/json"
	"io"
	"log"
	"os"
	"path/filepath"
	"sync"
	"time"
)

// Event is one thing that happened. Keep is the kind, and it is deliberately a
// small, closed vocabulary so the panel can group without guessing.
type Event struct {
	At      time.Time `json:"at"`
	Kind    string    `json:"kind"`
	Account string    `json:"account,omitempty"`
	Name    string    `json:"name,omitempty"`
	Detail  string    `json:"detail,omitempty"`
	Device  string    `json:"device,omitempty"`
}

// How much of the trail stays in memory. A few thousand events is weeks of a
// quiet room, and reading a file this size at startup costs nothing.
const keepEvents = 4000

type activityLog struct {
	mu   sync.Mutex
	path string
	list []Event
}

func newActivityLog() *activityLog {
	a := &activityLog{path: filepath.Join("data", "activity.log")}
	a.load()
	return a
}

func (a *activityLog) load() {
	f, err := os.Open(a.path)
	if err != nil {
		return
	}
	defer f.Close()

	// Read a line at a time and look at why each read ended. A scanner reports
	// trouble only through Err, and a line past its buffer is such trouble: the
	// loop stops exactly as it does at the end of the file, so everything below
	// the bad line would go unseen on every restart with nothing said.
	r := bufio.NewReaderSize(f, 64<<10)
	list := make([]Event, 0, 256)
	for {
		line, readErr := r.ReadSlice('\n')
		if readErr == bufio.ErrBufferFull {
			// Nothing this long is an event. Drop the rest of that line and keep
			// going, so one damaged line cannot hide what was written after it.
			log.Printf("activity: skipping a line past %d bytes in %s", 64<<10, a.path)
			for readErr == bufio.ErrBufferFull {
				_, readErr = r.ReadSlice('\n')
			}
			line = nil
		}
		if len(line) > 0 {
			var e Event
			if json.Unmarshal(line, &e) == nil && !e.At.IsZero() && e.Kind != "" {
				list = append(list, e)
			}
		}
		if readErr != nil {
			// Anything that is not simply the end of the file is said out loud:
			// a short trail and an unreadable one must not look the same.
			if readErr != io.EOF {
				log.Printf("activity: read %d events from %s and stopped: %v", len(list), a.path, readErr)
			}
			break
		}
	}
	if len(list) > keepEvents {
		list = list[len(list)-keepEvents:]
	}
	a.mu.Lock()
	a.list = list
	a.mu.Unlock()
}

// record writes one line and keeps it. It never returns an error: a full disk
// must not stop someone from saying something.
func (a *activityLog) record(e Event) {
	if e.At.IsZero() {
		e.At = time.Now().UTC()
	}
	if e.Kind == "" {
		return
	}

	a.mu.Lock()
	a.list = append(a.list, e)
	if len(a.list) > keepEvents {
		a.list = append([]Event{}, a.list[len(a.list)-keepEvents:]...)
	}
	a.mu.Unlock()

	line, err := json.Marshal(e)
	if err != nil {
		return
	}
	if err := os.MkdirAll(filepath.Dir(a.path), 0o755); err != nil {
		return
	}
	f, err := os.OpenFile(a.path, os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0o644)
	if err != nil {
		return
	}
	defer f.Close()
	_, _ = f.Write(append(line, '\n'))
}

// recent answers newest first, newest first being how a person reads a trail.
func (a *activityLog) recent(limit int, account string) []Event {
	if limit <= 0 || limit > keepEvents {
		limit = 200
	}
	a.mu.Lock()
	defer a.mu.Unlock()

	out := make([]Event, 0, limit)
	for i := len(a.list) - 1; i >= 0 && len(out) < limit; i-- {
		e := a.list[i]
		if account != "" && e.Account != account {
			continue
		}
		out = append(out, e)
	}
	return out
}

func (a *activityLog) count() int {
	a.mu.Lock()
	defer a.mu.Unlock()
	return len(a.list)
}
