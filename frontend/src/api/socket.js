import { io } from 'socket.io-client';

// Socket.io server runs on the same host as the REST API (without /api)
const url = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/api\/?$/, '');

// The server authenticates the connection with the session cookie and only pushes events
const socket = io(url, {
  autoConnect: false,
  withCredentials: true,
});

export default socket;
