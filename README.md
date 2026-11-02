# Still With Me 🕯️

A gentle, communal space for remembrance, grief support, and presence.

---

## 🌟 Overview

**Still With Me** is designed to connect people walking through grief and loss:
- **Community Feed:** Shared posts with five distinct intents (*vent, advice, distraction, sit with me, remember*).
- **Silent Support:** Light candles on posts and love replies to show quiet, non-intrusive presence.
- **Circles:** Public and private support spaces with real-time text chat and optional voice rooms.
- **Rituals & Tributes:** Personal memorials, tribute walls, and gentle remembrance reminders.
- **Cross-Platform:** Runs on Web, iOS, and Android using Expo (React Native) backed by a high-performance Go service.

---

## 🏗️ Architecture

```
┌──────────────────────────────────────┐
│  React Native / Expo Client          │
│  (Web, iOS, Android)                 │
└──────────────────┬───────────────────┘
                   │
    REST API & SSE │ (http://host:8090)
                   ▼
┌──────────────────────────────────────┐
│  Go Backend Hub                      │
│  - Community Feed API & Storage      │
│  - Real-Time SSE Stream (broadcast)  │
│  - Authentication & SMS Verification │
│  - Circles, Chat & WebRTC Handshake  │
│  - Static SPA Web Serving (dist/)    │
└──────────────────┬───────────────────┘
                   │
                   ▼
        ┌───────────────────────┐
        │  Data Storage         │
        │  - state.json         │
        │  - accounts.json      │
        │  - media/             │
        │  (or SQL: schema.sql) │
        └───────────────────────┘
```

---

## 🚀 Getting Started

### Prerequisites
- **Node.js** (v20+ recommended) & npm
- **Go** (1.22+ or 1.24+)

### 1. Running the Backend Server
```bash
cd server
go run .
```
The service will start on `http://localhost:8090`.

### 2. Running the Client (Web & Mobile)
From the project root:
```bash
# Install dependencies
npm install

# Start development server
npm start

# Or directly target web
npm run web
```

---

## 🐳 Running with Docker

You can package both the frontend and backend into a single self-hosted container:

```bash
docker build -t still-with-me .
docker run -p 8090:8090 -v swm-data:/app/data still-with-me
```

Then visit `http://localhost:8090` in your browser. Both the web application and all APIs will be served together seamlessly.

---

## ⚙️ Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `PORT` | HTTP port for Go backend | `8090` |
| `ENV` | Set to `production` in live environments (disables dev code leaks) | `development` |
| `WEB_DIR` | Path to static web bundle directory | `dist` or `../dist` |
| `EXPO_PUBLIC_API_URL` | Explicit backend URL for the mobile app | Automatically detected |
| `ALLOWED_ORIGINS` | Comma-separated list of allowed CORS origins | `*` in dev |
| `TWILIO_ACCOUNT_SID` | Twilio account SID for SMS delivery | Optional |
| `TWILIO_AUTH_TOKEN` | Twilio auth token | Optional |
| `TWILIO_FROM` | Twilio phone number or messaging service | Optional |
| `GOOGLE_CLIENT_ID` | Google OAuth Client ID | Optional |
| `SWM_ADMIN_KEY` | Secret key to access the `/admin` back room | Auto-generated in dev |

---

## 🗄️ Database & Schema

By default, the server runs with self-contained, atomic JSON file stores (`data/state.json` and `data/accounts.json`), meaning zero database configuration is required to get started.

For PostgreSQL deployment, see `server/schema.sql` which defines the full relational schema, indexes, and foreign keys.

---

## 🔒 Security & Privacy

- **No Dev Leakage in Production:** Verification codes are never returned in HTTP responses when `ENV=production`.
- **Platform Guards:** WebRTC voice calls and Google Identity scripts are guarded against runtime crashes on native Android and iOS devices.
- **Passwords:** Passwords use salted PBKDF2-HMAC-SHA256 digests. Session tokens are hashed with SHA-256 before storage.
