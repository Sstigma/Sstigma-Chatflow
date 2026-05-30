const express = require("express");
const { getAuth, getDb } = require("../config/firebase");
const { authenticate } = require("../middleware/auth");

const router = express.Router();

// Generate a unique username from displayName or email
async function generateUsername(db, baseName) {
  // Sanitize: lowercase, letters/numbers/underscores only, max 20 chars
  const base =
    baseName
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, "_")
      .replace(/_+/g, "_")
      .replace(/^_|_$/g, "")
      .slice(0, 20) || "user";

  // Check if it's available
  const existing = await db
    .collection("users")
    .where("username", "==", base)
    .limit(1)
    .get();
  if (existing.empty) return base;

  // Append random suffix until unique
  for (let i = 0; i < 10; i++) {
    const candidate = `${base.slice(0, 16)}_${Math.floor(Math.random() * 9000) + 1000}`;
    const check = await db
      .collection("users")
      .where("username", "==", candidate)
      .limit(1)
      .get();
    if (check.empty) return candidate;
  }
  return `${base}_${Date.now()}`;
}

// Register / sync user profile after Firebase Auth sign-in
router.post("/sync", authenticate, async (req, res) => {
  try {
    const { uid, email, displayName, photoURL } = req.user;
    const db = getDb();

    const userRef = db.collection("users").doc(uid);
    const existing = await userRef.get();

    // Use Firebase displayName if set, otherwise derive from email (before @)
    const resolvedName =
      displayName && displayName.trim()
        ? displayName.trim()
        : email.split("@")[0];

    const userData = {
      uid,
      email,
      displayName: resolvedName,
      photoURL: photoURL || null,
      updatedAt: new Date().toISOString(),
    };

    if (!existing.exists) {
      // First time: generate a unique username
      const username = await generateUsername(db, resolvedName);
      userData.username = username;
      userData.createdAt = new Date().toISOString();
      userData.status = "offline";
    } else {
      // Existing user: backfill username if missing
      const existingData = existing.data();
      if (!existingData.username) {
        const username = await generateUsername(db, resolvedName);
        userData.username = username;
      }
    }

    await userRef.set(userData, { merge: true });

    // Return the full merged doc so client always has username
    const updated = await userRef.get();
    res.json({ user: updated.data() });
  } catch (err) {
    console.error("Sync error:", err);
    res.status(500).json({ error: "Failed to sync user" });
  }
});

// Get user profile
router.get("/profile/:uid", authenticate, async (req, res) => {
  try {
    const db = getDb();
    const user = await db.collection("users").doc(req.params.uid).get();
    if (!user.exists) return res.status(404).json({ error: "User not found" });
    res.json(user.data());
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch profile" });
  }
});

// Search users by email OR username
router.get("/search", authenticate, async (req, res) => {
  try {
    const { q } = req.query;
    if (!q || q.trim().length < 1) return res.json([]);

    const db = getDb();
    const query = q.trim().toLowerCase();

    // Run both searches in parallel
    const [emailSnap, usernameSnap] = await Promise.all([
      db
        .collection("users")
        .where("email", ">=", query)
        .where("email", "<=", query + "\uf8ff")
        .limit(10)
        .get(),
      db
        .collection("users")
        .where("username", ">=", query)
        .where("username", "<=", query + "\uf8ff")
        .limit(10)
        .get(),
    ]);

    // Merge, deduplicate by uid, exclude self
    const seen = new Set();
    const users = [];
    [...emailSnap.docs, ...usernameSnap.docs].forEach((d) => {
      const data = d.data();
      if (!seen.has(data.uid) && data.uid !== req.user.uid) {
        seen.add(data.uid);
        users.push(data);
      }
    });

    res.json(users);
  } catch (err) {
    console.error("Search error:", err);
    res.status(500).json({ error: "Search failed" });
  }
});

// Update display name and username
router.patch("/update-profile", authenticate, async (req, res) => {
  try {
    const { username, displayName } = req.body;
    const { uid } = req.user;
    const db = getDb();

    // Validate username
    const clean = (username || "").trim().toLowerCase();
    if (!clean || clean.length < 3 || !/^[a-z0-9_]+$/.test(clean)) {
      return res.status(400).json({ error: "Invalid username format" });
    }

    // Check uniqueness — exclude self
    const existing = await db
      .collection("users")
      .where("username", "==", clean)
      .limit(1)
      .get();
    if (!existing.empty && existing.docs[0].id !== uid) {
      return res.status(409).json({ error: "Username is already taken" });
    }

    const updates = {
      username: clean,
      displayName: (displayName || "").trim() || clean,
      updatedAt: new Date().toISOString(),
    };

    await db.collection("users").doc(uid).update(updates);

    res.json({ success: true, user: updates });
  } catch (err) {
    console.error("Update profile error:", err);
    res.status(500).json({ error: "Failed to update profile" });
  }
});

module.exports = router;
