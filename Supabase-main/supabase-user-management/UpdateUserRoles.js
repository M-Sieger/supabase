import process from "node:process";
import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';

/**
 * Supabase admin client setup.
 * Configure SUPABASE_URL and SUPABASE_SERVICE_KEY in .env.
 */
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_KEY;
const admin = createClient(supabaseUrl, supabaseServiceKey);

/**
 * Set a custom role for a user by email.
 * @param {string} email - User's email address.
 * @param {string} newRole - Custom role to assign.
 */
async function setCustomRole(email, newRole) {
  // 1. Fetch user by email
  const { data, error } = await admin.auth.admin.listUsers({ query: email });
  if (error) throw error;
  const user = data.users.find(u => u.email.toLowerCase() === email.toLowerCase());
  if (!user) {
    console.warn('User not found:', email);
    return;
  }

  // 2. Merge new role into user metadata
  const merged = { ...user.user_metadata, custom_role: newRole };

  // 3. Update user metadata
  const { error: upErr } = await admin.auth.admin.updateUserById(user.id, {
    user_metadata: merged
  });
  if (upErr) throw upErr;

  console.log(`✅ ${email} → custom_role = ${newRole}`);
}

// Bulk update driver
await Promise.all(
  ['denis.rinas@ekd-solar.de'].map(e => setCustomRole(e, 'EKD'))
);
console.log('🎉  Bulk update complete.');