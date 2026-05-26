const admin = require("firebase-admin");

let db;
let auth;

function initFirebase() {
  if (admin.apps.length > 0) return;

  const serviceAccount = {
    type: "service_account",
    project_id: process.env.FIREBASE_PROJECT_ID,
    private_key: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n"),
    client_email: process.env.FIREBASE_CLIENT_EMAIL,
  };

  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
  });

  db = admin.firestore();
  auth = admin.auth();

  console.log("🔥 Firebase Admin initialized");
}

function getDb() {
  if (!db)
    throw new Error("Firebase not initialized. Call initFirebase() first.");
  return db;
}

function getAuth() {
  if (!auth)
    throw new Error("Firebase not initialized. Call initFirebase() first.");
  return auth;
}

module.exports = { initFirebase, getDb, getAuth };
