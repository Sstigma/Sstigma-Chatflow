const { getDb } = require('../config/firebase');
const { v4: uuidv4 } = require('uuid');

// Track online users: Map<userId, Set<socketId>>
const onlineUsers = new Map();

function setupSocketHandlers(io) {
  io.on('connection', (socket) => {
    const { userId, displayName, photoURL } = socket;
    console.log(`✅ User connected: ${displayName} (${userId})`);

    // ── Online Presence ────────────────────────────────────────────────────
    if (!onlineUsers.has(userId)) onlineUsers.set(userId, new Set());
    onlineUsers.get(userId).add(socket.id);

    // Broadcast presence to everyone
    io.emit('presence:update', {
      userId,
      status: 'online',
      lastSeen: new Date().toISOString(),
    });

    // Send current online users list to the newly connected user
    socket.emit('presence:list', Array.from(onlineUsers.keys()));

    // ── Join Room ──────────────────────────────────────────────────────────
    socket.on('room:join', async ({ roomId }) => {
      socket.join(roomId);
      socket.currentRoom = roomId;

      // Notify others in the room
      socket.to(roomId).emit('room:user_joined', {
        userId,
        displayName,
        photoURL,
        roomId,
      });

      // Mark messages as read
      await markMessagesRead(roomId, userId).catch(console.error);

      console.log(`📥 ${displayName} joined room ${roomId}`);
    });

    // ── Leave Room ─────────────────────────────────────────────────────────
    socket.on('room:leave', ({ roomId }) => {
      socket.leave(roomId);
      socket.to(roomId).emit('room:user_left', { userId, roomId });
    });

    // ── Send Message ───────────────────────────────────────────────────────
    socket.on('message:send', async (data) => {
      const { roomId, text, mediaUrl, mediaType, replyTo } = data;

      if (!roomId) return socket.emit('error', { message: 'roomId required' });

      const messageId = uuidv4();
      const timestamp = new Date().toISOString();

      const message = {
        id: messageId,
        roomId,
        senderId: userId,
        senderName: displayName,
        senderPhoto: photoURL,
        text: text || null,
        mediaUrl: mediaUrl || null,
        mediaType: mediaType || null, // 'image' | 'video' | 'file'
        replyTo: replyTo || null,
        readBy: [userId],
        createdAt: timestamp,
      };

      // Persist to Firestore
      try {
        const db = getDb();
        await db
          .collection('rooms')
          .doc(roomId)
          .collection('messages')
          .doc(messageId)
          .set(message);

        // Update room's last message
        await db.collection('rooms').doc(roomId).update({
          lastMessage: {
            text: text || (mediaType ? `📎 ${mediaType}` : ''),
            senderId: userId,
            senderName: displayName,
            timestamp,
          },
          updatedAt: timestamp,
        });
      } catch (err) {
        console.error('Firestore write error:', err);
        socket.emit('error', { message: 'Failed to save message' });
        return;
      }

      // Broadcast to room (including sender for confirmation)
      io.to(roomId).emit('message:new', message);
      console.log(`💬 Message in ${roomId} from ${displayName}`);
    });

    // ── Typing Indicators ──────────────────────────────────────────────────
    socket.on('typing:start', ({ roomId }) => {
      socket.to(roomId).emit('typing:update', {
        userId,
        displayName,
        isTyping: true,
        roomId,
      });
    });

    socket.on('typing:stop', ({ roomId }) => {
      socket.to(roomId).emit('typing:update', {
        userId,
        displayName,
        isTyping: false,
        roomId,
      });
    });

    // ── Read Receipts ──────────────────────────────────────────────────────
    socket.on('message:read', async ({ roomId, messageId }) => {
      try {
        await markMessagesRead(roomId, userId);
        socket.to(roomId).emit('message:read_update', { userId, messageId, roomId });
      } catch (err) {
        console.error('Read receipt error:', err);
      }
    });

    // ── Delete Message ─────────────────────────────────────────────────────
    socket.on('message:delete', async ({ roomId, messageId }) => {
      try {
        const db = getDb();
        const msgRef = db
          .collection('rooms')
          .doc(roomId)
          .collection('messages')
          .doc(messageId);

        const msg = await msgRef.get();
        if (!msg.exists || msg.data().senderId !== userId) {
          return socket.emit('error', { message: 'Unauthorized' });
        }

        await msgRef.update({ deleted: true, text: null, mediaUrl: null });
        io.to(roomId).emit('message:deleted', { messageId, roomId });
      } catch (err) {
        console.error('Delete error:', err);
      }
    });

    // ── Disconnect ─────────────────────────────────────────────────────────
    socket.on('disconnect', () => {
      const sockets = onlineUsers.get(userId);
      if (sockets) {
        sockets.delete(socket.id);
        if (sockets.size === 0) {
          onlineUsers.delete(userId);

          // Update last seen in Firestore
          getDb()
            .collection('users')
            .doc(userId)
            .set({ lastSeen: new Date().toISOString(), status: 'offline' }, { merge: true })
            .catch(console.error);

          io.emit('presence:update', {
            userId,
            status: 'offline',
            lastSeen: new Date().toISOString(),
          });
        }
      }
      console.log(`❌ Disconnected: ${displayName}`);
    });
  });
}

async function markMessagesRead(roomId, userId) {
  const db = getDb();
  const unread = await db
    .collection('rooms')
    .doc(roomId)
    .collection('messages')
    .where('readBy', 'array-contains', userId)
    .get();

  // Only mark messages NOT already read by this user
  const allMessages = await db
    .collection('rooms')
    .doc(roomId)
    .collection('messages')
    .orderBy('createdAt', 'desc')
    .limit(50)
    .get();

  const batch = db.batch();
  allMessages.docs.forEach((doc) => {
    const data = doc.data();
    if (!data.readBy?.includes(userId)) {
      batch.update(doc.ref, {
        readBy: [...(data.readBy || []), userId],
      });
    }
  });
  await batch.commit();
}

module.exports = { setupSocketHandlers };
