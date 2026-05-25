const express = require('express');
const { getDb } = require('../config/firebase');
const { authenticate } = require('../middleware/auth');
const { v4: uuidv4 } = require('uuid');

const router = express.Router();

// Get all rooms for the current user
router.get('/', authenticate, async (req, res) => {
  try {
    const db = getDb();
    const snapshot = await db
      .collection('rooms')
      .where('members', 'array-contains', req.user.uid)
      .orderBy('updatedAt', 'desc')
      .get();

    const rooms = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
    res.json(rooms);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch rooms' });
  }
});

// Create a direct message room
router.post('/direct', authenticate, async (req, res) => {
  try {
    const { targetUserId } = req.body;
    const myId = req.user.uid;

    if (!targetUserId) return res.status(400).json({ error: 'targetUserId required' });

    const db = getDb();

    // Check if DM already exists between these two users
    const existing = await db
      .collection('rooms')
      .where('type', '==', 'direct')
      .where('members', 'array-contains', myId)
      .get();

    const existingRoom = existing.docs.find((d) =>
      d.data().members.includes(targetUserId)
    );

    if (existingRoom) {
      return res.json({ id: existingRoom.id, ...existingRoom.data() });
    }

    // Fetch target user info
    const targetUser = await db.collection('users').doc(targetUserId).get();
    if (!targetUser.exists) return res.status(404).json({ error: 'User not found' });

    const roomId = uuidv4();
    const now = new Date().toISOString();

    const room = {
      id: roomId,
      type: 'direct',
      members: [myId, targetUserId],
      memberInfo: {
        [myId]: {
          displayName: req.user.displayName,
          photoURL: req.user.photoURL,
        },
        [targetUserId]: {
          displayName: targetUser.data().displayName,
          photoURL: targetUser.data().photoURL,
        },
      },
      lastMessage: null,
      createdAt: now,
      updatedAt: now,
    };

    await db.collection('rooms').doc(roomId).set(room);
    res.status(201).json(room);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to create room' });
  }
});

// Create a group room
router.post('/group', authenticate, async (req, res) => {
  try {
    const { name, memberIds } = req.body;
    const myId = req.user.uid;

    if (!name || !memberIds?.length) {
      return res.status(400).json({ error: 'name and memberIds required' });
    }

    const db = getDb();
    const allMembers = [...new Set([myId, ...memberIds])];

    // Fetch all member info
    const memberInfoPromises = allMembers.map((uid) =>
      db.collection('users').doc(uid).get()
    );
    const memberDocs = await Promise.all(memberInfoPromises);
    const memberInfo = {};
    memberDocs.forEach((doc) => {
      if (doc.exists) {
        const { displayName, photoURL } = doc.data();
        memberInfo[doc.id] = { displayName, photoURL };
      }
    });

    const roomId = uuidv4();
    const now = new Date().toISOString();

    const room = {
      id: roomId,
      type: 'group',
      name,
      members: allMembers,
      memberInfo,
      adminId: myId,
      lastMessage: null,
      createdAt: now,
      updatedAt: now,
    };

    await db.collection('rooms').doc(roomId).set(room);
    res.status(201).json(room);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to create group' });
  }
});

// Get single room
router.get('/:roomId', authenticate, async (req, res) => {
  try {
    const db = getDb();
    const room = await db.collection('rooms').doc(req.params.roomId).get();
    if (!room.exists) return res.status(404).json({ error: 'Room not found' });

    const data = room.data();
    if (!data.members.includes(req.user.uid)) {
      return res.status(403).json({ error: 'Not a member' });
    }

    res.json({ id: room.id, ...data });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch room' });
  }
});

module.exports = router;
