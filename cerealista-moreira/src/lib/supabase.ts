import { createClient } from '@supabase/supabase-js'

// Auth usa a conta já existente; os dados da Cerealista ficam no dispositivo
// e não são enviados às tabelas comerciais ou industriais do Supabase.
export const supabase = createClient(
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
