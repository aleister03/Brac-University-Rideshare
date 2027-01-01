// This file is kept so every existing `import api from '../api/axios'`
// across the app keeps working unchanged. It used to contain a hand-written
// adapter that silently rerouted every call to Supabase instead of the
// real Express backend — that adapter has been removed. `http.js` is the
// real axios client, pointed at the Express/MongoDB API.
import http from './http';

export default http;
