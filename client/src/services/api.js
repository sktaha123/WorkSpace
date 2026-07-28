import axios from 'axios';
import { supabase } from '../lib/supabase';

const backendUrl = import.meta.env.VITE_BACKEND_URL;
const API = axios.create({
  baseURL: backendUrl ? `${backendUrl}/api` : '/api',
  withCredentials: true,
});

// Auto-attach Supabase session JWT to every API request
API.interceptors.request.use(async (config) => {
  const { data: { session } } = await supabase.auth.getSession();
  if (session?.access_token) {
    config.headers.Authorization = `Bearer ${session.access_token}`;
  }
  return config;
});

export default API;
