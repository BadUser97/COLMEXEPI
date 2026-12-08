import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { CONFIG, isSupabaseStorageMode } from '../config.js';

let adminClient: SupabaseClient | null = null;

export function getSupabaseAdmin(): SupabaseClient | null {
  if (!isSupabaseStorageMode()) return null;
  if (!adminClient) {
    adminClient = createClient(CONFIG.supabaseUrl, CONFIG.supabaseServiceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false
      }
    });
  }
  return adminClient;
}
