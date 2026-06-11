# 💬 ChatFlow — Real-Time Messaging App

> A full-stack, cross-platform real-time messaging application built with React Native, Node.js, Firebase, and WebSockets.

---

## ✨ Features

- 🔴 **Real-time messaging** via WebSockets (Socket.IO)
- 📸 **Media sharing** — images, videos, and files up to 25MB via Cloudinary
- 📱 **Cross-platform** — iOS, Android, and Web from a single codebase
- 🔐 **Authentication** — Email/Password & Google OAuth (web + mobile) via Firebase Auth
- 👤 **Unique usernames** — enforced atomically at the database level; chosen at sign-up and locked permanently
- 🔍 **User search** — find anyone by email or @username
- 🟢 **Online presence** — live online/offline status indicators
- ⌨️ **Typing indicators** with multi-user support
- ✅ **Read receipts** and message delete
- 🖼️ **In-app image lightbox** — tap to expand; save to Photos on mobile
- 📋 **Contact profile panel** — view shared media, documents, and links; clear or delete conversations
- 💬 **Emoji picker** with 8 categories and search
- 🌙 **Dark mode** UI throughout web and mobile
- ⚙️ **Profile settings** — update display name or password via bottom sheet (web & mobile)
- 🗑️ **Real-time clear/delete** — instant sync across all connected clients via Socket.IO
- 🛡️ **Security** — all dependencies audited and patched; no high-severity CVEs

---

## 🧱 Tech Stack

| Layer         | Technology              |
| ------------- | ----------------------- |
| Mobile        | React Native (Expo)     |
| Web Client    | React + Vite            |
| Backend       | Node.js + Express       |
| Real-time     | Socket.IO (WebSockets)  |
| Database      | Firebase Firestore      |
| Media Storage | Cloudinary (free tier)  |
| Auth          | Firebase Authentication |
| CI/CD         | GitHub Actions          |
| Backend Host  | Railway                 |
| Web Host      | Firebase Hosting        |
| Mobile Deploy | Expo EAS Build          |

---

## 📁 Project Structure

```
chatflow/
├── .github/
│   └── workflows/   deploy.yml (CI/CD — test, build, deploy)
├── server/          # Node.js + Express + Socket.IO backend
│   └── src/
│       ├── config/      firebase.js (Admin SDK)
│       ├── middleware/  auth.js, socketAuth.js
│       ├── routes/      auth.js, rooms.js, messages.js, upload.js
│       └── socket/      handlers.js (all WS events)
├── mobile/          # React Native (Expo) mobile app
│   └── src/
│       ├── config/      firebase.js, api.js
│       ├── context/     AuthContext.js, SocketContext.js
│       └── screens/     Login, Rooms, Chat, Profile, UsernameSetup
├── web/             # React + Vite web client
│   └── src/
│       ├── config/      firebase.js
│       ├── context/     AuthContext.jsx, SocketContext.jsx
│       └── pages/       LoginPage, ChatPage, UsernameSetup
├── docs/            # API.md, DEPLOYMENT.md
├── firestore.rules  # Firestore security rules
├── storage.rules    # Storage security rules
└── firebase.json    # Hosting config
```

---

## 🚀 Quick Start

### Prerequisites

- Node.js 20+
- npm
- Firebase project ([free tier](https://firebase.google.com) works)
- Cloudinary account ([free tier](https://cloudinary.com) — no credit card required)
- Expo Go app (for mobile testing)

### 1. Clone & Install

```bash
git clone https://github.com/Sstigma/chatflow.git
cd chatflow
npm run install:all
```

### 2. Firebase Setup

1. Go to [Firebase Console](https://console.firebase.google.com/) and create a new project
2. Enable **Authentication** → Sign-in method → **Email/Password** + **Google**
3. Enable **Firestore Database** → start in production mode → apply rules:
   ```bash
   firebase deploy --only firestore:rules
   ```
4. Project Settings → Your Apps → **Add Web App** → copy `firebaseConfig`
5. Project Settings → Service Accounts → **Generate new private key** → use for server env vars

> ⚠️ Do **not** enable Firebase Storage — media uploads use Cloudinary instead.

### 3. Cloudinary Setup

1. Sign up at [cloudinary.com](https://cloudinary.com) (free, no credit card)
2. From your dashboard copy: **Cloud name**, **API Key**, **API Secret**

### 4. Environment Variables

**Server** (`server/.env`):

```env
PORT=4000
FIREBASE_PROJECT_ID=your-project-id
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nYOUR_KEY\n-----END PRIVATE KEY-----\n"
FIREBASE_CLIENT_EMAIL=firebase-adminsdk-xxxxx@your-project.iam.gserviceaccount.com
CLIENT_URL=http://localhost:5173
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret
```

**Web** (`web/.env`):

```env
VITE_API_URL=http://localhost:4000
VITE_SOCKET_URL=http://localhost:4000
VITE_FIREBASE_API_KEY=your-api-key
VITE_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your-project-id
VITE_FIREBASE_STORAGE_BUCKET=your-project.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=123456789
VITE_FIREBASE_APP_ID=your-app-id
```

**Mobile** (`mobile/.env`):

```env
EXPO_PUBLIC_API_URL=http://localhost:4000
EXPO_PUBLIC_SOCKET_URL=http://localhost:4000
EXPO_PUBLIC_FIREBASE_API_KEY=your-api-key
EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
EXPO_PUBLIC_FIREBASE_PROJECT_ID=your-project-id
EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET=your-project.appspot.com
EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=123456789
EXPO_PUBLIC_FIREBASE_APP_ID=your-app-id
EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID=your-android-client-id
EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID=your-ios-client-id
EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=your-web-client-id
```

> 💡 When testing on a physical device, replace `localhost` with your machine's local IP (e.g. `192.168.1.10`). Find it with `ipconfig` on Windows or `ifconfig` on Mac/Linux.

### 5. Run in Development

```bash
npm run dev           # Start everything simultaneously

npm run dev:server    # Backend API + WebSocket on :4000
npm run dev:web       # React web app on :5173
npm run dev:mobile    # Expo dev server — scan QR with Expo Go
```

Open [http://localhost:5173](http://localhost:5173) and register an account to get started.

---

## 👤 Account & Username Rules

| Field        | Set at   | Changeable |
| ------------ | -------- | ---------- |
| Username     | Sign-up  | ❌ Never   |
| Email        | Sign-up  | ❌ Never   |
| Display Name | Any time | ✅ Yes     |
| Password     | Any time | ✅ Yes     |

- Usernames are **globally unique** — enforced via a dedicated `usernames` Firestore collection where the document ID is the username; no two users can ever share one
- Google sign-in users are prompted to set a username before accessing the app
- Duplicate usernames return a `409` error — no auto-numbering fallback
- Username availability is checked client-side before account creation to prevent orphaned Firebase Auth accounts

---

## 🔒 Security

All direct and transitive dependencies are audited. Key versions:

| Package          | Version    | Notes                         |
| ---------------- | ---------- | ----------------------------- |
| `multer`         | `^2.0.0`   | Patched all DoS CVEs          |
| `firebase-admin` | `^13.0.0`  | Node 22 compatible            |
| `undici`         | `>=6.21.2` | Forced via overrides          |
| `tar`            | `^6.2.1`   | Forced via overrides (mobile) |
| `@xmldom/xmldom` | `^0.9.8`   | Forced via overrides (mobile) |

---

## 🌐 Deployment

### Backend → Railway

```bash
cd server && railway login && railway up
```

Add all `server/.env` values as Railway environment variables.

### Web → Firebase Hosting

```bash
cd web && npm run build && cd ..
firebase deploy --only hosting
```

### Mobile → Expo EAS

```bash
cd mobile
eas build --platform all
eas submit --platform android
```

### CI/CD — GitHub Actions

Push to `main` automatically:

1. Installs and builds the web app
2. Deploys web to Firebase Hosting
3. Deploys server to Railway

Set these GitHub repository secrets for the pipeline to work:

```
VITE_API_URL, VITE_SOCKET_URL, VITE_FIREBASE_*
FIREBASE_SERVICE_ACCOUNT_SSTIGMA_CHATFLOW
RAILWAY_TOKEN, RAILWAY_SERVICE_ID
```

---

## 📖 Documentation

- [API Reference](docs/API.md)
- [Deployment Guide](docs/DEPLOYMENT.md)

---

## 🤝 Contributing

Pull requests are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

---

## 📄 License

MIT © 2026 — Built with ❤️ as a portfolio project
