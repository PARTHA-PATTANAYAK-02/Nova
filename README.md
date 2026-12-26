<div align="center">

<img src="./FRONTEND/public/pwa-192x192.png" alt="NOVA Logo" width="88" height="88" />

# NOVA

### *A quieter place to be loud. Share moments, spark conversations, and find your people.*

A full-stack, real-time, installable **Progressive Web App (PWA)** combining visual social networking, **Nova Pulse** (text-first microblogging), **Nova Ask** (anonymous AMA Q&A), **Nova Time Capsules** (future-locked notes), real-time messaging, and built-in **Gemini AI**.

<p align="center">
  <a href="https://nova-frontend-yioy.onrender.com">
    <img src="https://img.shields.io/badge/Live%20App-NOVA-6366F1?style=for-the-badge&logo=render&logoColor=white" alt="Live App" />
  </a>
  <img src="https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black" alt="React 19" />
  <img src="https://img.shields.io/badge/Vite-6-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite 6" />
  <img src="https://img.shields.io/badge/Node.js-Express%205-339933?style=for-the-badge&logo=node.js&logoColor=white" alt="Express 5" />
  <img src="https://img.shields.io/badge/MongoDB-Mongoose%208-47A248?style=for-the-badge&logo=mongodb&logoColor=white" alt="MongoDB" />
  <img src="https://img.shields.io/badge/Socket.IO-Real--Time-010101?style=for-the-badge&logo=socket.io&logoColor=white" alt="Socket.IO" />
  <img src="https://img.shields.io/badge/PWA-Installable-5A0FC8?style=for-the-badge&logo=pwa&logoColor=white" alt="PWA" />
</p>

</div>

---

## ✨ Key Features

### 1. Social Feed, Reels & Stories
- **Feed & Discover Tabs:** Real-time `Feed` (following + self) and ranked `Discover` stream.
- **Multi-Step Post Composer:** Upload up to 5 photos/videos with original quality, live upload progress `%` (minimizable background upload pill), failed-upload edit & retry, scheduled publishing, tagging, collaborators, captions, and polls.
- **Built-in Photo Editor:** Filters, adjustments, and cropping inside the app.
- **Reels Player:** Vertical scroll-snap video player with smart bandwidth-friendly playback, `↑/↓/M` shortcuts, and double-tap heart burst.
- **24h Stories, Highlights & Live Notes:** Ephemeral stories, profile highlights, and 24h status notes bar inside Chat.
- **Saved Collections & Trending Hashtags:** Organize bookmarked posts into custom collections and explore exact trending hashtag counts with 7-day sparklines.
- **Creator Tools:** Shareable **9:16 Story Card PNG**, **Profile/Post QR Code**, and Creator Insights modal.

### 2. Nova Pulse *(Text-First Conversations)*
- **Three Post Modes:** `Thought` (500 chars), `Discussion` (2,000 chars + title), and `Poll` (2–4 options + expiration).
- **Discovery & Live Feed:** `For You`, `Following`, and `Trending` feeds, topic filters, search, trending Pulse hashtags, and a non-intrusive real-time **`↑ N new Pulse`** live pill.
- **Rich Interactions:** Like, Repost, **Quote Pulse** (1-level flattened), Save/Bookmark (`Profile → Saved → Pulses`), Share to Chat, Edit/Delete, **Pin Pulse to Profile**, and 1-level nested replies.
- **AI Writing & Reading:** **Nova AI Polish** in the composer (with 1-tap Undo) and **AI 3-Bullet Thread Summary** on Discussions & active threads (powered by Gemini free tier + caching).
- **Rich Link Previews:** Free SSRF-safe OpenGraph & YouTube oEmbed preview cards inside both Pulse and Chat.
- **Moderation & Profile Integration:** Mute authors in Pulse, report content, reply privacy controls (`Everyone` / `Following`), and dedicated Profile Pulse sub-tabs (`Pulses | Replies | Private Likes`) with engagement stats.

### 3. Nova Ask *(Anonymous AMA / Q&A)*
- **True Server-Side Anonymity:** Ask questions on any user's profile publicly or **anonymously** — when anonymous, sender identity is stripped from API responses, Socket.IO payloads, and Web Push alerts.
- **Private Ask Inbox (`/ask`):** `Pending | Answered` tabs, live unread sidebar/mobile badges, pause toggle (`Accepting: ON / Paused`), shareable Ask link, and spam rate-limiting.
- **Answer on Pulse:** Publish answers directly as glowing **`ASK · Anonymous / @user`** Q&A cards inside Nova Pulse.

### 4. Nova Time Capsules *(Future-Locked Notes)*
- **Seal Notes for Later (`/capsules`):** Send a locked message to your future self or as a gift to a friend with presets (`Tomorrow`, `7 days`, `30 days`, `New Year`, or `Custom` date/time).
- **Server-Side Lock & Live Countdown:** The backend strictly withholds the message body until `unlockAt <= now`. Sealed cards show a live ticking countdown across 5 envelope themes (`Cosmic`, `Sunset`, `Aurora`, `Gold`, `Obsidian`).
- **Auto-Unlock Alerts:** Background sweeper notifies recipients (including Self Capsules!) via real-time socket + Web Push when ready to break the seal, with 1-tap **Share to Pulse**.

### 5. Real-Time Messaging & Groups
- **DMs & Group Chats:** Instant Socket.IO messaging, group creation, member & admin management, live typing indicators, online/last-seen status, and smooth auto-scroll pinned to latest messages & typing bubbles.
- **Rich Media & Controls:** Photos, videos, **voice notes** (waveform + playback speed), swipe-to-reply, emoji reactions, pin/star/forward, in-chat search & jump, per-chat wallpapers, unread count badges & `All | Direct | Groups | Unread` filters.
- **Disappearing Messages:** Per-chat timer (`Off | 24h | 7d`) powered by a **MongoDB native TTL partial index** with live cross-device sync and system messages.
- **In-Chat Previews:** Native cards for shared **Posts**, **Pulses**, and external **Links**.

### 6. Notifications, AI & Theme Studio
- **Unified Alerts:** Real-time Socket.IO + **Background Web Push** + background-tab OS banners (deduplicated via shared notification tags). Proactive permission prompt + automatic device sync across accounts.
- **Opt-In Creator Bell:** Follow + tap the **Bell** icon on any profile to get notified whenever that creator publishes a new Post (instant/scheduled) or Pulse — zero spam for everyone else.
- **Manage Lists:** Dedicated **Creator Bell Alerts** & **Muted in Pulse** manager inside `Settings → Notifications`.
- **Nova AI Assistant:** Embedded chat panel + floating global orb for NOVA help, captions, and creative writing.
- **Theme Studio & PWA:** Multiple dark & light palettes, **Command Palette (`Ctrl + K`)**, voice dictation, mobile virtual-keyboard optimization, and an installable PWA with **network-first shell updates** and automatic Service Worker refresh.

---

## 🏗️ Architecture

```mermaid
flowchart LR
    U["Browser / Installed PWA\n(React 19 + Vite 6 + Tailwind v4)"]
    SW["Service Worker (sw.js)\nWorkbox + Web Push"]
    API["Express 5 API\n(Node.js + Render)"]
    SIO["Socket.IO Server\n(Real-Time Events)"]
    DB[("MongoDB Atlas\n(Mongoose 8 + TTL)")]
    CLD["Cloudinary\n(Media Storage)"]
    GEM["Google Gemini API\n(Free Tier AI)"]
    WP["Web Push (VAPID)"]

    U <-->|HTTPS + Cookies| API
    U <-->|WebSocket| SIO
    U <--> SW
    API <--> DB
    API <--> CLD
    API <--> GEM
    API --> WP --> SW
    SIO --> U
```

---

## 🛠️ Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, Vite 6, Tailwind CSS v4, Radix UI, Redux Toolkit, Redux Persist, Axios, Framer Motion, Socket.IO Client, Lucide Icons, Sonner, `vite-plugin-pwa` (Workbox) |
| **Backend** | Node.js, Express 5, MongoDB, Mongoose 8, Socket.IO, JWT (Access + Refresh Cookies), `bcryptjs`, Multer, Sharp, Cloudinary, `@google/generative-ai`, `web-push` |
| **Deployment** | Render Static Site (Frontend) + Render Web Service (Backend) + MongoDB Atlas |

---

## 🔒 Security & Engineering Highlights
- **Authentication & Sessions:** HttpOnly JWT access/refresh tokens, email OTP registration & password reset, active device session listing & remote revoke.
- **SSRF Protection:** Link preview scraper strictly validates protocols, blocks private/loopback/metadata IPs on every redirect hop, caps HTML reads at `180 KB`, stops at `</head>`, and caches results.
- **True Anonymity & Time Locks:** `Ask` masks anonymous senders server-side; `Capsule` strips sealed message bodies server-side until `unlockAt`.
- **Complete Account Deletion:** Transaction-safe cascading cleanup across all 17 Mongoose models (`User`, `Post`, `Comment`, `Pulse`, `PulseReply`, `Ask`, `Capsule`, `Story`, `Highlight`, `Note`, `Collection`, `Conversation`, `Message`, `Notification`, `Session`, `PushSubscription`, `EmailOtp`) + Cloudinary asset removal.
- **Performance:** Route-level lazy loading + split vendor chunks (`vendor-react`, `vendor-motion`, `vendor-utils`, `vendor-ui`, `vendor-icons`, `vendor-socket`, `vendor-qr`) keeping initial entry chunk lightweight (~`478 kB` raw / `~119 kB` gzip).

---

## 📂 Project Structure

```text
NOVA/
├── BACKEND/
│   ├── config/          # Environment & config loader
│   ├── controllers/     # Route handlers (auth, post, pulse, ask, capsule, message, ai, linkPreview, push, ...)
│   ├── middlewares/     # JWT auth & Multer upload
│   ├── models/          # 17 Mongoose schemas
│   ├── routes/          # Express routers (/api/v1/*)
│   ├── services/        # Gemini AI service
│   ├── socket/          # Socket.IO setup & presence
│   ├── utils/           # Web Push, notifications, cleanup, schedulers, account deletion
│   └── index.js         # Entry point
├── FRONTEND/
│   ├── public/          # Icons, manifest assets, logo.gif
│   ├── src/
│   │   ├── components/  # ask, auth, capsules, chat, comments, common, feed, layout, notifications, onboarding, profile, pulse, search, settings, ui
│   │   ├── context/     # Theme provider
│   │   ├── hooks/       # Data fetching, RTM, back-button handling
│   │   ├── lib/         # API client, push notifications, link preview, activity badges, uploads
│   │   ├── redux/       # Auth, post, chat, socket, notification slices
│   │   ├── App.jsx      # Router & global socket wiring
│   │   └── sw.js        # Custom Workbox + Web Push service worker
│   └── vite.config.js   # Vite + PWA + vendor chunking
└── README.md
```

---

## ⚙️ Environment Variables

Create `BACKEND/.env` and `FRONTEND/.env` locally (never commit `.env` files).

### Backend (`BACKEND/.env`)
| Variable | Purpose |
| :--- | :--- |
| `PORT` / `HOST` | Server bind address (default `8000` / `0.0.0.0`) |
| `NODE_ENV` | `development` or `production` |
| `CLIENT_URLS` | Comma-separated allowed CORS frontend origins |
| `MONGODB_URI` | MongoDB connection string |
| `JWT_SECRET` | Secret for signing auth tokens |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Media storage credentials |
| `GEMINI_API_KEY` | Google Gemini API key (free tier supported) |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Web Push keys (`npx web-push generate-vapid-keys`) |
| `SERVICE_ID`, `PUBLIC_KEY`, `EMAILJS_PRIVATE_KEY`, `EMAILJS_RESET_TEMPLATE_ID`, `EMAILJS_VERIFY_TEMPLATE_ID` | EmailJS OTP delivery |
| `ABSTRACT_EMAIL_API_KEY` *(optional)* | Email deliverability validation |

### Frontend (`FRONTEND/.env`)
| Variable | Purpose |
| :--- | :--- |
| `VITE_API_URL` | Backend API base URL (e.g., `http://localhost:8000`) |

---

## 🚀 Local Setup

```bash
# 1. Clone the repository
git clone https://github.com/PARTHA-PATTANAYAK-02/Nova.git
cd Nova

# 2. Install & start Backend
cd BACKEND
npm install
npm run dev

# 3. Install & start Frontend (in a new terminal)
cd ../FRONTEND
npm install
npm run dev
```

Frontend runs on `http://localhost:5173` and Backend on `http://localhost:8000`.

### Recommended Render Static Site Headers
For instant PWA updates and long-term asset caching, add these rules under **Render Dashboard → Frontend Static Site → Headers**:

| Path | Header | Value |
| :--- | :--- | :--- |
| `/sw.js` | `Cache-Control` | `no-cache, no-store, must-revalidate` |
| `/index.html` | `Cache-Control` | `no-cache` |
| `/assets/*` | `Cache-Control` | `public, max-age=31536000, immutable` |

---

## 👨‍💻 Author

Built with care by **Partha Pattanayak** — [GitHub](https://github.com/PARTHA-PATTANAYAK-02/Nova)

<div align="center">
  <sub>If you like NOVA, consider giving the repository a ⭐ on GitHub!</sub>
</div>
