const { getAuth } = require('../config/firebase');

async function authenticateSocket(socket, next) {
  try {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error('Authentication required'));

    const decoded = await getAuth().verifyIdToken(token);
    socket.userId = decoded.uid;
    socket.userEmail = decoded.email;
    socket.displayName = decoded.name || decoded.email;
    socket.photoURL = decoded.picture || null;

    next();
  } catch (err) {
    console.error('Socket auth error:', err.message);
    next(new Error('Invalid token'));
  }
}

module.exports = { authenticateSocket };
