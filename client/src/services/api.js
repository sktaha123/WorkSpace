import axios from 'axios';
import { currentSession, supabase } from '../lib/supabase';
import { withSavedData } from './savedData';
import { shareRequests } from './shareRequests';
import { trServer } from '../utils/language';

const backendUrl = import.meta.env.VITE_BACKEND_URL;
const API = axios.create({
  baseURL: backendUrl ? `${backendUrl}/api` : '/api',
  withCredentials: true,
  adapter: withSavedData(shareRequests(axios.getAdapter(axios.defaults.adapter))),
});

// Cache access token in memory to prevent blocking storage reads on every request
let cachedAccessToken = null;

// Keep memory token synced with Supabase auth state changes
supabase.auth.onAuthStateChange((event, session) => {
  cachedAccessToken = session?.access_token || null;
});

// Fast request interceptor using cached token
API.interceptors.request.use(async (config) => {
  if (!cachedAccessToken) {
    const session = await currentSession();
    cachedAccessToken = session?.access_token || null;
  }

  if (cachedAccessToken) {
    config.headers.Authorization = `Bearer ${cachedAccessToken}`;
  }
  return config;
});

// Response interceptor: auto-refresh expired JWT and transparently retry
API.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    // Check if 401 unauthorized & not already retried
    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;

      try {
        // Force refresh session token from Supabase
        const { data: { session }, error: refreshErr } = await supabase.auth.refreshSession();
        if (session?.access_token && !refreshErr) {
          cachedAccessToken = session.access_token;
          originalRequest.headers.Authorization = `Bearer ${session.access_token}`;
          return API(originalRequest);
        }
      } catch (refreshError) {
        console.warn('Auto token refresh failed:', refreshError);
      }
    }

    return Promise.reject(error);
  }
);

// What the server says is shown as it is, so it is put in the person's language here.
const translate = (data) => { if (data && typeof data === 'object' && typeof data.message === 'string') data.message = trServer(data.message); };
API.interceptors.response.use(
  (response) => { translate(response.data); return response; },
  (error) => { translate(error.response?.data); return Promise.reject(error); },
);

export default API;
