# StrangerConnect

StrangerConnect is a free, anonymous random stranger communication platform supporting real-time **Text Chat**, **Voice Chat**, and **Video Chat** with zero account registration.

## Stack

- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Lucide React
- **Backend:** Node.js, Express, Socket.IO
- **Audio / Video:** Peer-to-peer WebRTC with configurable STUN & TURN servers
- **Database:** MongoDB via Mongoose (with automatic in-memory fallback when `MONGODB_URI` is not set)
- **Validation & Security:** Zod, Helmet, CORS origin checks, sliding-window rate limiting, salted `scrypt` password hashing, HMAC-signed Bearer admin tokens

## Project Structure

```
├── server.ts                  # Express + HTTP + Socket.IO + Vite entry point
├── shared/
│   └── types.ts               # Shared TypeScript interfaces and constants
├── server/
│   ├── config/
│   │   ├── env.ts             # Environment config & STUN/TURN builder
│   │   └── database.ts        # Mongoose MongoDB connection manager
│   ├── models/                # Mongoose schemas (Session, ActiveUser, Report, BlockedUser, Admin, ModerationEvent)
│   ├── services/              # Auth, Moderation, Store, and Matchmaking services
│   ├── middleware/            # Rate limiting & RBAC/session auth middleware
│   ├── controllers/           # REST controllers (session, safety, admin, contact)
│   ├── routes/                # Express routers (/api and /api/admin)
│   └── sockets/
│       └── socketHandler.ts   # Socket.IO matchmaking, chat, and WebRTC signaling
└── src/
    ├── App.tsx                # Root SPA state and Socket.IO lifecycle
    ├── lib/
    │   ├── api.ts             # Typed REST API client
    │   └── useWebRTC.ts       # WebRTC peer connection & audio level hook
    └── components/            # Navbar, Homepage, PreferencesModal, ChatRoom, ReportModal, LegalModal, AdminDashboard, Toast
```

## Quick Start (Local)

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and configure any optional services:
   ```bash
   cp .env.example .env
   ```
3. Start development server (serves both frontend and backend on port 3000):
   ```bash
   npm run dev
   ```
4. Open `http://localhost:3000` in **two separate browser tabs or devices** to test real 2-user matchmaking, text chat, voice chat, and WebRTC video calling.

## Configuration

| Variable | Description |
| --- | --- |
| `PORT` | HTTP/WebSocket server port (default `3000`) |
| `APP_URL` | Public deployment URL used for CORS |
| `MONGODB_URI` | MongoDB connection string (MongoDB Atlas or self-hosted). When omitted, StrangerConnect runs with an honest in-memory store. |
| `ADMIN_EMAIL` | Optional administrator email override |
| `ADMIN_PASSWORD` | Optional administrator password override. If unset, the `/admin` view renders a one-time setup form to create the initial superadmin account. |
| `STUN_URLS` | Comma-separated STUN server URLs (defaults to Google public STUN) |
| `TURN_URL` / `TURN_USERNAME` / `TURN_CREDENTIAL` | Optional TURN relay credentials for reliable WebRTC calls across strict NATs and corporate firewalls |

## Production Build & Deployment

```bash
npm run build
NODE_ENV=production npm start
```

Before deploying publicly:
1. Set `MONGODB_URI` so reports, blocks, sessions, and moderation logs persist across restarts.
2. Set `ADMIN_EMAIL` and a strong `ADMIN_PASSWORD` in your environment secrets (or immediately claim the first-run admin setup form).
3. Configure a TURN server (`TURN_URL`, `TURN_USERNAME`, `TURN_CREDENTIAL`) for reliable peer-to-peer video and voice calls across symmetric NATs.
