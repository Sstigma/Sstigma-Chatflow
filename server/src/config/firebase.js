const admin = require('firebase-admin');

let db;
let storage;
let auth;

function initFirebase() {
  if (admin.apps.length > 0) return;

  const serviceAccount = {
    type: 'service_account',
    project_id: process.env.FIREBASE_PROJECT_ID,
    private_key: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
    client_email: process.env.FIREBASE_CLIENT_EMAIL,
  };

  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
    storageBucket: `${process.env.FIREBASE_PROJECT_ID}.appspot.com`,
  });

  db = admin.firestore();
  storage = admin.storage();
  auth = admin.auth();

  console.log('🔥 Firebase Admin initialized');
}

function getDb() {
  if (!db) throw new Error('Firebase not initialized');
  return db;
}

function getStorage() {
  if (!storage) throw new Error('Firebase not initialized');
  return storage;
}

function getAuth() {
  if (!auth) throw new Error('Firebase not initialized');
  return auth;
}

module.exports = { initFirebase, getDb, getStorage, getAuth };
