// Sending the six digits.
//
// Twilio is used because it is one form post and no library. If its three keys
// are not in the environment, this file reports that it cannot send, and the
// service shows the code on screen instead so the whole flow can be walked
// through on the laptop before a phone is involved. The verification itself is
// identical either way: expiring, single use, attempt limited.
package main

import (
	"errors"
	"io"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"
)

var errNoSMS = errors.New("no sms provider is configured")

type SMS struct {
	sid      string
	token    string
	from     string
	service  string
	endpoint string
	enabled  bool
	client   *http.Client
}

func smsFromEnv() SMS {
	s := SMS{
		sid:      strings.TrimSpace(os.Getenv("TWILIO_ACCOUNT_SID")),
		token:    strings.TrimSpace(os.Getenv("TWILIO_AUTH_TOKEN")),
		from:     strings.TrimSpace(os.Getenv("TWILIO_FROM")),
		service:  strings.TrimSpace(os.Getenv("TWILIO_MESSAGING_SERVICE_SID")),
		endpoint: strings.TrimSpace(os.Getenv("TWILIO_ENDPOINT")),
		client:   &http.Client{Timeout: 12 * time.Second},
	}
	if s.endpoint == "" {
		s.endpoint = "https://api.twilio.com"
	}
	s.enabled = s.sid != "" && s.token != "" && (s.from != "" || s.service != "")
	return s
}

// send hands one message to Twilio. Anything other than a 2xx is a failure the
// caller has to report, because a code that never arrived is not a code.
func (s SMS) send(to, body string) error {
	if !s.enabled {
		return errNoSMS
	}
	form := url.Values{}
	form.Set("To", to)
	form.Set("Body", body)
	if s.from != "" {
		form.Set("From", s.from)
	} else {
		form.Set("MessagingServiceSid", s.service)
	}

	endpoint := strings.TrimSuffix(s.endpoint, "/") +
		"/2010-04-01/Accounts/" + url.PathEscape(s.sid) + "/Messages.json"
	req, err := http.NewRequest(http.MethodPost, endpoint, strings.NewReader(form.Encode()))
	if err != nil {
		return err
	}
	req.SetBasicAuth(s.sid, s.token)
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")

	res, err := s.client.Do(req)
	if err != nil {
		return err
	}
	defer res.Body.Close()
	detail, _ := io.ReadAll(io.LimitReader(res.Body, 4<<10))
	if res.StatusCode < 200 || res.StatusCode > 299 {
		return errors.New("twilio said " + res.Status + ": " + strings.TrimSpace(string(detail)))
	}
	return nil
}
