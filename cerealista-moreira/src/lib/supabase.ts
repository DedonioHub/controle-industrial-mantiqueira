import { createClient } from '@supabase/supabase-js'
import type { Database } from '../types/database'

// The publishable key is intended for browser use. Database access is protected by RLS.
// Never place a Supabase service_role or secret key in this file.
export const supabase = createClient<Database>(
  'https://uunhewtaphufpdhtiguz.supabase.co',
  'sb_publishable_j7w7iQqwlIyf5IZvVPYoAw_KJOKZlkd',
  {
    auth: {
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: true,
    },
  },
)
