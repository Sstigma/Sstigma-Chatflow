const express = require('express');
const { getDb } = require('../config/firebase');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

// Get messages for a room (paginated)
router.get('/:roomId', authenticate, async (req, res) => {
  try {
    const { roomId } = req.params;
    const { before, limit = 50 } = req.query;

    const db = getDb();

    // Verify membership
    const room = await db.collection('rooms').doc(roomId).get();
    if (!room.exists || !room.data().members.includes(req.user.uid)) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    let query = db
      .collection('rooms')
      .doc(roomId)
      .collection('messages')
      .orderBy('createdAt', 'desc')
      .limit(parseInt(limit));

    if (before) {
      const cursor = await db
        .collection('rooms')
        .doc(roomId)
        .collection('messages')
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
    res.status(500).json({ error: 'Failed to fetch messages' });
  }
});

module.exports = router;
