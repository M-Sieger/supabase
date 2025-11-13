
import 'dotenv/config';
import process from 'node:process';
import { createClient } from '@supabase/supabase-js';
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_KEY;
const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);

async function fetchUser() {
  const email = 'testuser@testdomain.de';
  const { data, error } = await supabaseAdmin.auth.admin.listUsers({ query: email });

  if (error) return console.error('Error fetching user:', error);
  
  const user = data.users.find(u => u.email.toLowerCase() === email.toLowerCase());
  if (!user) return console.warn('User not found.');

  console.log('User metadata:', user.user_metadata);
}

fetchUser();
