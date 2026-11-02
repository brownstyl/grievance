// Google sign in, verified on this side.
//
// The browser hands back a signed ID token, which is a JWT. Nothing in it is
// believed until its signature checks out against Google's published keys, and
// until the audience is this app, the issuer is Google, and the token has not
// expired. That is the difference between "Google says this is who it is" and
// "a page typed a name into a box".
package main

import (
	"context"
	"crypto"
	"crypto/rsa"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math/big"
	"net/http"
	"os"
	"strings"
	"sync"
	"time"
)

var b64 = base64.RawURLEncoding

type GoogleClaims struct {
	Sub     string
	Email   string
	Name    string
	Picture string
}

type jwk struct {
	Kty string `json:"kty"`
	Kid string `json:"kid"`
	Use string `json:"use"`
	Alg string `json:"alg"`
	N   string `json:"n"`
	E   string `json:"e"`
}

type GoogleVerifier struct {
	clientID string
	jwksURL  string
	client   *http.Client

	mu      sync.Mutex
	keys    map[string]*rsa.PublicKey
	fetched time.Time
}

func googleFromEnv() GoogleVerifier {
	url := strings.TrimSpace(os.Getenv("GOOGLE_JWKS_URL"))
	if url == "" {
		url = "https://www.googleapis.com/oauth2/v3/certs"
	}
	return GoogleVerifier{
		clientID: strings.TrimSpace(os.Getenv("GOOGLE_CLIENT_ID")),
		jwksURL:  url,
		client:   &http.Client{Timeout: 8 * time.Second},
		keys:     map[string]*rsa.PublicKey{},
	}
}

// loadKeys fetches the published keys. A file path is accepted as well as an
// address, so the verifier can be proved against a key this laptop made.
func (g *GoogleVerifier) loadKeys(ctx context.Context) (map[string]*rsa.PublicKey, error) {
	var raw []byte
	if strings.HasPrefix(g.jwksURL, "http://") || strings.HasPrefix(g.jwksURL, "https://") {
		req, err := http.NewRequestWithContext(ctx, http.MethodGet, g.jwksURL, nil)
		if err != nil {
			return nil, err
		}
		res, err := g.client.Do(req)
		if err != nil {
			return nil, err
		}
		defer res.Body.Close()
		if res.StatusCode != http.StatusOK {
			return nil, fmt.Errorf("jwks answered %s", res.Status)
		}
		raw, err = io.ReadAll(io.LimitReader(res.Body, 1<<20))
		if err != nil {
			return nil, err
		}
	} else {
		path := strings.TrimPrefix(g.jwksURL, "file://")
		body, err := os.ReadFile(path)
		if err != nil {
			return nil, err
		}
		raw = body
	}

	var set struct {
		Keys []jwk `json:"keys"`
	}
	if err := json.Unmarshal(raw, &set); err != nil {
		return nil, err
	}
	out := map[string]*rsa.PublicKey{}
	for _, k := range set.Keys {
		if k.Kty != "RSA" || k.Kid == "" || k.N == "" || k.E == "" {
			continue
		}
		n, err := b64.DecodeString(k.N)
		if err != nil {
			continue
		}
		e, err := b64.DecodeString(k.E)
		if err != nil || len(e) == 0 || len(e) > 4 {
			continue
		}
		exp := 0
		for _, b := range e {
			exp = exp<<8 | int(b)
		}
		if exp < 3 {
			continue
		}
		out[k.Kid] = &rsa.PublicKey{N: new(big.Int).SetBytes(n), E: exp}
	}
	if len(out) == 0 {
		return nil, errors.New("no usable keys were published")
	}
	return out, nil
}

func (g *GoogleVerifier) key(ctx context.Context, kid string, force bool) (*rsa.PublicKey, error) {
	g.mu.Lock()
	if !force && time.Since(g.fetched) < time.Hour {
		if pub, ok := g.keys[kid]; ok {
			g.mu.Unlock()
			return pub, nil
		}
	}
	g.mu.Unlock()

	keys, err := g.loadKeys(ctx)
	if err != nil {
		return nil, err
	}

	g.mu.Lock()
	g.keys = keys
	g.fetched = time.Now()
	pub, ok := keys[kid]
	g.mu.Unlock()
	if !ok {
		return nil, errors.New("that token was signed with a key Google does not publish")
	}
	return pub, nil
}

// verify checks the signature and then every claim that matters. Order is
// deliberate: nothing inside the token is read as fact until the signature has
// said the token is really from Google.
func (g *GoogleVerifier) verify(ctx context.Context, token string) (GoogleClaims, error) {
	var out GoogleClaims

	parts := strings.Split(token, ".")
	if len(parts) != 3 {
		return out, errors.New("that is not a Google token")
	}

	headRaw, err := b64.DecodeString(parts[0])
	if err != nil {
		return out, errors.New("that token's header is unreadable")
	}
	var head struct {
		Alg string `json:"alg"`
		Kid string `json:"kid"`
	}
	if err := json.Unmarshal(headRaw, &head); err != nil {
		return out, errors.New("that token's header is unreadable")
	}
	// Only one algorithm is ever accepted. Trusting the header's own choice is
	// how tokens get forged with "none".
	if head.Alg != "RS256" || head.Kid == "" {
		return out, errors.New("that token is not signed the way Google signs")
	}

	sig, err := b64.DecodeString(parts[2])
	if err != nil {
		return out, errors.New("that signature is unreadable")
	}
	digest := sha256.Sum256([]byte(parts[0] + "." + parts[1]))

	pub, err := g.key(ctx, head.Kid, false)
	if err != nil {
		return out, err
	}
	if err := rsa.VerifyPKCS1v15(pub, crypto.SHA256, digest[:], sig); err != nil {
		// Keys rotate. One refetch, then it is a real failure.
		pub, err = g.key(ctx, head.Kid, true)
		if err != nil {
			return out, err
		}
		if err := rsa.VerifyPKCS1v15(pub, crypto.SHA256, digest[:], sig); err != nil {
			return out, errors.New("that token's signature does not check out")
		}
	}

	bodyRaw, err := b64.DecodeString(parts[1])
	if err != nil {
		return out, errors.New("that token is unreadable")
	}
	var claims struct {
		Iss           string          `json:"iss"`
		Aud           json.RawMessage `json:"aud"`
		Exp           int64           `json:"exp"`
		Iat           int64           `json:"iat"`
		Email         string          `json:"email"`
		EmailVerified bool            `json:"email_verified"`
		Sub           string          `json:"sub"`
		Name          string          `json:"name"`
		Picture       string          `json:"picture"`
	}
	if err := json.Unmarshal(bodyRaw, &claims); err != nil {
		return out, errors.New("that token is unreadable")
	}

	if claims.Iss != "accounts.google.com" && claims.Iss != "https://accounts.google.com" {
		return out, errors.New("that token was not issued by Google")
	}
	if !audienceHas(claims.Aud, g.clientID) {
		return out, errors.New("that token was issued for a different application")
	}
	now := time.Now().Unix()
	if claims.Exp == 0 || now > claims.Exp+60 {
		return out, errors.New("that token has expired")
	}
	if claims.Iat != 0 && claims.Iat > now+300 {
		return out, errors.New("that token is from the future")
	}
	if claims.Sub == "" || claims.Email == "" {
		return out, errors.New("that Google account is missing what is needed")
	}
	if !claims.EmailVerified {
		return out, errors.New("that Google email is not verified")
	}

	return GoogleClaims{
		Sub:     claims.Sub,
		Email:   claims.Email,
		Name:    claims.Name,
		Picture: claims.Picture,
	}, nil
}

// audienceHas accepts both spellings Google uses: one string, or a list.
func audienceHas(raw json.RawMessage, want string) bool {
	if want == "" || len(raw) == 0 {
		return false
	}
	var one string
	if err := json.Unmarshal(raw, &one); err == nil {
		return one == want
	}
	var many []string
	if err := json.Unmarshal(raw, &many); err == nil {
		for _, v := range many {
			if v == want {
				return true
			}
		}
	}
	return false
}
