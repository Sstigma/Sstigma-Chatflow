const express = require("express");
const { getDb } = require("../config/firebase");
const { authenticate } = require("../middleware/auth");

const router = express.Router();

// Get messages for a room (paginated)
router.get("/:roomId", authenticate, async (req, res) => {
  try {
    const { roomId } = req.params;
    const { before, limit = 50 } = req.query;

    const db = getDb();

    // Verify membership
    const room = await db.collection("rooms").doc(roomId).get();
    if (!room.exists || !room.data().members.includes(req.user.uid)) {
      return res.status(403).json({ error: "Unauthorized" });
    }

    let query = db
      .collection("rooms")
      .doc(roomId)
      .collection("messages")
      .orderBy("createdAt", "desc")
      .limit(parseInt(limit));

    if (before) {
      const cursor = await db
        .collection("rooms")
        .doc(roomId)
        .collection("messages")
        .doc(before)
        .get();
      if (cursor.exists) query = query.startAfter(cursor);
    }

    const snapshot = await query.get();
    const messages = snapshot.docs.map((d) => d.data()).reverse();

    res.json({
      messages,
      hasMore: messages.length === parseInt(limit),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch messages" });
  }
});

// Clear all messages in a room (room stays, messages deleted)
router.delete("/:roomId/clear", authenticate, async (req, res) => {
  try {
    const { roomId } = req.params;
    const db = getDb();

    const room = await db.collection("rooms").doc(roomId).get();
    if (!room.exists || !room.data().members.includes(req.user.uid)) {
      return res.status(403).json({ error: "Unauthorized" });
    }

    // Delete all messages in batches of 500
    const col = db.collection("rooms").doc(roomId).collection("messages");
    let deleted = 0;
    let snap = await col.limit(500).get();
    while (!snap.empty) {
      const batch = db.batch();
      snap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
      deleted += snap.docs.length;
      snap = await col.limit(500).get();
    }

    // Reset lastMessage on the room
    await db.collection("rooms").doc(roomId).update({
      lastMessage: null,
      updatedAt: new Date().toISOString(),
    });

    res.json({ success: true, deleted });
  } catch (err) {
    console.error("Clear chat error:", err);
    res.status(500).json({ error: "Failed to clear chat" });
  }
});

// Delete entire room + all messages
router.delete("/:roomId/room", authenticate, async (req, res) => {
  try {
    const { roomId } = req.params;
    const db = getDb();

    const room = await db.collection("rooms").doc(roomId).get();
    if (!room.exists || !room.data().members.includes(req.user.uid)) {
      return res.status(403).json({ error: "Unauthorized" });
    }

    // Delete all messages first
    const col = db.collection("rooms").doc(roomId).collection("messages");
    let snap = await col.limit(500).get();
    while (!snap.empty) {
      const batch = db.batch();
      snap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
      snap = await col.limit(500).get();
    }

    // Delete the room document
    await db.collection("rooms").doc(roomId).delete();

    res.json({ success: true });
  } catch (err) {
    console.error("Delete room error:", err);
    res.status(500).json({ error: "Failed to delete room" });
  }
});

module.exports = router;
