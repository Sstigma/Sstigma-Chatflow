# 💬 ChatFlow — Real-Time Messaging App

> A full-stack, cross-platform real-time messaging application built with React Native, Node.js, Firebase, and WebSockets.

---

## ✨ Features

- 🔴 **Real-time messaging** via WebSockets (Socket.IO)
- 📸 **Media sharing** — images, videos, and files up to 25MB via Firebase Storage
- 📱 **Cross-platform** — iOS, Android, and Web from a single codebase
- 🔐 **Authentication** — Email/Password & Google OAuth via Firebase Auth
- 🟢 **Online presence** — live online/offline status indicators
- ⌨️ **Typing indicators** with multi-user support
- ✅ **Read receipts** and message delete
- 💾 **Persistent chat history** stored in Firestore
- 🔍 **User search** — find anyone by email or @username
- 🌙 **Dark mode** UI throughout

---

## 🧱 Tech Stack

| Layer         | Technology              |
| ------------- | ----------------------- |
| Mobile        | React Native (Expo)     |
| Web Client    | React + Vite            |
| Backend       | Node.js + Express       |
| Real-time     | Socket.IO (WebSockets)  |
| Database      | Firebase Firestore      |
| Storage       | Firebase Storage        |
| Auth          | Firebase Authentication |
| Backend Host  | Railway                 |
| Web Host      | Firebase Hosting        |
| Mobile Deploy | Expo EAS Build          |

---

## 📁 Project Structure

```
chatflow/
├── server/          # Node.js + Express + Socket.IO backend
│   └── src/
│       ├── config/      firebase.js (Admin SDK)
│       ├── middleware/  auth.js, socketAuth.js
│       ├── routes/      auth, rooms, messages, upload
│       └── socket/      handlers.js (all WS events)
├── mobile/          # React Native (Expo) mobile app
│   └── src/
│       ├── config/      firebase.js
│       ├── context/     AuthContext, SocketContext
│       └── screens/     Login, Rooms, Chat
├── web/             # React + Vite web client
│   └── src/
│       ├── config/      firebase.js
│       ├── context/     AuthContext, SocketContext
│       └── pages/       LoginPage, ChatPage
├── docs/            # API.md, DEPLOYMENT.md
├── firestore.rules  # Firestore security rules
├── storage.rules    # Storage security rules
└── firebase.json    # Hosting config
```

---

## 🚀 Quick Start

### Prerequisites

- Node.js 18+
- npm or yarn
- Firebase project ([free tier](https://firebase.google.com) works)
- Expo Go app (for mobile testing)

### 1. Clone & Install

```bash
git clone https://github.com/Sstigma/chatflow.git
cd chatflow

# Install all dependencies at once
npm run install:all
```

### 2. Firebase Setup

1. Go to [Firebase Console](https://console.firebase.google.com/) and create a new project
2. Enable **Authentication** → Sign-in method → Email/Password + Google
3. Enable **Firestore Database** → production mode → apply `firestore.rules`
4. Enable **Storage** → production mode → apply `storage.rules`
5. Project Settings → Your Apps → Add Web App → copy `firebaseConfig`
6. Project Settings → Service Accounts → Generate new private key → copy credentials for server

### 3. Environment Variables

**Server** (`server/.env`):

```env
PORT=4000
FIREBASE_PROJECT_ID=your-project-id
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nYOUR_KEY\n-----END PRIVATE KEY-----\n"
FIREBASE_CLIENT_EMAIL=firebase-adminsdk-xxxxx@your-project.iam.gserviceaccount.com
CLIENT_URL=http://localhost:5173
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
```

> 💡 When testing on a physical device, replace `localhost` with your machine's local IP address (e.g. `192.168.1.10`). Find it with `ipconfig` on Windows or `ifconfig` on Mac/Linux.

### 4. Run in Development

```bash
# Start everything simultaneously
npm run dev

# Or start each individually:
npm run dev:server    # Backend API + WebSocket on :4000
npm run dev:web       # React web app on :5173
npm run dev:mobile    # Expo dev server — scan QR with Expo Go
```

Open [http://localhost:5173](http://localhost:5173) in your browser and register an account to get started.

---

## 🌐 Deployment

### Backend → Railway

```bash
cd server
railway login
railway up
```

Set all `server/.env` values as Railway environment variables. Your backend URL will be something like `https://chatflow-server.up.railway.app`.

### Web → Firebase Hosting

```bash
# Update VITE_API_URL and VITE_SOCKET_URL in web/.env to your Railway URL
cd web && npm run build
cd ..
firebase deploy --only hosting
```

Then update `CLIENT_URL` in Railway to your new Firebase Hosting URL.

### Mobile → Expo EAS

```bash
cd mobile
eas build --platform all
eas submit --platform android   # or ios
```

For a portfolio demo, sharing the Expo Go QR code is a free alternative to app store submission.
