const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseServiceRoleKey) {
  console.error('❌ Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in server/.env');
}

// Service role client — for admin operations (bypasses RLS)
// NEVER expose this key to the frontend
const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

// Anon client — for verifying user JWTs
const supabaseAnon = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

const noSession = { autoRefreshToken: false, persistSession: false };

// A fresh client per sign-in, so no session is ever shared between requests.
// Never call sign-in methods on supabaseAdmin.
const createAuthClient = () => createClient(supabaseUrl, supabaseAnonKey, { auth: noSession });

// Acts as the calling user, so auth.uid() works inside SQL functions.
const createUserClient = (accessToken) => createClient(supabaseUrl, supabaseAnonKey, {
  auth: noSession,
  global: { headers: { Authorization: `Bearer ${accessToken}` } },
});

module.exports = { supabaseAdmin, supabaseAnon, createAuthClient, createUserClient };
