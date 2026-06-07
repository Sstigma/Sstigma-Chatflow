const express = require("express");
const { getDb } = require("../config/firebase");
const { authenticate } = require("../middleware/auth");

const router = express.Router();

// POST /api/auth/sync — called on every login + after registration
router.post("/sync", authenticate, async (req, res) => {
  try {
    const { uid, email, displayName: authDisplayName, photoURL } = req.user;
    // During registration, displayName may not be in the token yet — accept from body
    const displayName =
      req.body?.displayName?.trim() || authDisplayName || email.split("@")[0];
    const db = getDb();
    const userRef = db.collection("users").doc(uid);
    const existing = await userRef.get();

    if (!existing.exists) {
      // First time — create full profile
      const requestedUsername = (req.body?.username || "")
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_]/g, "");

      // Reject if username missing or invalid
      if (!requestedUsername || requestedUsername.length < 3) {
        return res
          .status(400)
          .json({ error: "Username must be at least 3 characters." });
      }

      // Atomically reserve the username using Firestore document ID uniqueness.
      // The 'usernames' collection uses username as doc ID — if it exists, creation fails.
      const usernameRef = db.collection("usernames").doc(requestedUsername);
      try {
        await db.runTransaction(async (tx) => {
          const usernameDoc = await tx.get(usernameRef);
          if (usernameDoc.exists) {
            throw new Error("TAKEN");
          }
          tx.set(usernameRef, { uid, reservedAt: new Date().toISOString() });
        });
      } catch (err) {
        if (err.message === "TAKEN") {
          return res
            .status(409)
            .json({
              error: `@${requestedUsername} is already taken. Please choose a different username.`,
            });
        }
        throw err;
      }

      const newUser = {
        uid,
        email,
        displayName: displayName,
        username: requestedUsername,
        photoURL: photoURL || null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        status: "offline",
      };
      await userRef.set(newUser);
      return res.json({ user: newUser });
    }

    // Existing user — only update displayName/photoURL, NEVER username or email
    const updates = {
      displayName: displayName || existing.data().displayName,
      photoURL: photoURL || existing.data().photoURL || null,
      updatedAt: new Date().toISOString(),
    };
    await userRef.update(updates);
    const updated = { ...existing.data(), ...updates };
    res.json({ user: updated });
  } catch (err) {
    console.error("Sync error:", err);
    res.status(500).json({ error: "Failed to sync user" });
  }
});

// PATCH /api/auth/update-profile — only displayName allowed
router.patch("/update-profile", authenticate, async (req, res) => {
  try {
    const { displayName } = req.body;
    const { uid } = req.user;
    if (!displayName || !displayName.trim()) {
      return res.status(400).json({ error: "Display name cannot be empty" });
    }
    const db = getDb();
    const updates = {
      displayName: displayName.trim(),
      updatedAt: new Date().toISOString(),
    };
    await db.collection("users").doc(uid).update(updates);
    res.json({ success: true, user: updates });
  } catch (err) {
    console.error("Update profile error:", err);
    res.status(500).json({ error: "Failed to update profile" });
  }
});

// GET /api/auth/check-username?username= — public availability check (no auth needed)
router.get("/check-username", async (req, res) => {
  res.setHeader("Content-Type", "application/json");
  try {
    const username = (req.query.username || "").trim().toLowerCase();
    if (!username || username.length < 3) {
      return res.json({ available: false, reason: "Too short" });
    }
    if (!/^[a-z0-9_]{3,20}$/.test(username)) {
      return res.json({ available: false, reason: "Invalid format" });
    }
    const db = getDb();
    // Check the usernames collection — doc ID is the username, guarantees uniqueness
    const doc = await db.collection("usernames").doc(username).get();
    res.json({ available: !doc.exists });
  } catch (err) {
    console.error("check-username error:", err);
    res.status(500).json({ error: "Check failed" });
  }
});

// GET /api/auth/profile/:uid
router.get("/profile/:uid", authenticate, async (req, res) => {
  try {
    const db = getDb();
    const doc = await db.collection("users").doc(req.params.uid).get();
    if (!doc.exists) return res.status(404).json({ error: "User not found" });
    res.json(doc.data());
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch profile" });
  }
});

// GET /api/auth/search?q=
router.get("/search", authenticate, async (req, res) => {
  try {
    const { q } = req.query;
    if (!q || q.trim().length < 1) return res.json([]);
    const db = getDb();
    const query = q.trim().toLowerCase();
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
    res.status(500).json({ error: "Search failed" });
  }
});

module.exports = router;
