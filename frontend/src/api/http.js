import axios from 'axios';

// Points at your Express backend (see VITE_API_URL in .env), e.g.
// http://localhost:5000/api — every call below is relative to this,
// so api.get('/users') resolves to http://localhost:5000/api/users.
const baseURL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

// The session lives in an HttpOnly cookie that scripts cannot read
const http = axios.create({ baseURL, withCredentials: true });

// An expired or invalid session sends the person back to the sign-in page
http.interceptors.response.use(undefined, (err) => {
  if (err.response?.status === 401 && !err.config.url.startsWith('/auth/')) {
    window.dispatchEvent(new Event('session-expired'));
  }
  return Promise.reject(err);
});

// Uploaded pictures are stored as '/uploads/...' on the API server, not on the frontend
const origin = baseURL.replace(/\/api\/?$/, '');
const absolutise = (value) => {
  if (value && typeof value === 'object') {
    Object.keys(value).forEach((key) => {
      const v = value[key];
      if (key === 'profilePicture' && v?.startsWith?.('/uploads/')) value[key] = origin + v;
      else absolutise(v);
    });
  }
  return value;
};
http.interceptors.response.use((res) => { absolutise(res.data); return res; });

export default http;
