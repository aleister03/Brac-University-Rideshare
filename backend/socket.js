const session = require('./auth/session');
const { loadUser } = require('./middleware/auth');

// Server -> client only. The session cookie authenticates the connection, and
// it is re-checked so that logged-out or expired sessions are disconnected.
module.exports = (io) => {
  const check = (socket) => loadUser(socket.request, session.tokenFrom(socket.request.headers.cookie)).catch(() => null);
  io.use(async (socket, next) => {
    const found = await check(socket);
    if (!found) return next(new Error('Not authorized'));
    socket.userId = found.user.id;
    next();
  });
  io.on('connection', (socket) => socket.join('user_' + socket.userId));
  setInterval(async () => {
    for (const socket of io.of('/').sockets.values()) if (!(await check(socket))) socket.disconnect(true);
  }, 60000).unref();
};
