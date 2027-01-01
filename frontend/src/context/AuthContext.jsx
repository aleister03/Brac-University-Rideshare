import { createContext, useContext, useEffect, useState } from 'react';
import api from '../api/axios';

const AuthContext = createContext();

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('user')) || null; } catch { return null; }
  });

  const login = (userData) => {
    localStorage.setItem('user', JSON.stringify(userData));
    setUser(userData);
  };

  // The role is set at registration and comes from the server
  const sessionRole = user?.userType === 'student' ? (user.role === 'rider' ? 'Rider' : 'Passenger') : null;

  const updateUser = (updatedData) => {
    const merged = { ...user, ...updatedData };
    localStorage.setItem('user', JSON.stringify(merged));
    setUser(merged);
  };

  const clearClient = () => {
    localStorage.removeItem('token'); // left over from older versions
    localStorage.removeItem('user');
    localStorage.removeItem('sessionRole');
    setUser(null);
  };

  // Ends the session on the server, then clears the browser
  const logout = async () => {
    await api.post('/auth/logout').catch(() => {});
    clearClient();
  };

  useEffect(() => {
    window.addEventListener('session-expired', clearClient);
    if (user) api.get('/auth/me').then(({ data }) => {
      localStorage.setItem('user', JSON.stringify(data.user));
      setUser(data.user);
    }).catch((err) => { if (err.response?.status === 401) clearClient(); });
    return () => window.removeEventListener('session-expired', clearClient);
  }, []);

  return (
    <AuthContext.Provider value={{ user, sessionRole, login, updateUser, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
