// GitHub Action: Setze Supabase custom_role für einen User per Email & Rolle
import process from "node:process";
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_KEY;
const admin = createClient(supabaseUrl, supabaseServiceKey);

async function setCustomRoleAction(email, newRole) {
  const { data, error } = await admin.auth.admin.listUsers({ email });
  if (error) throw error;
  const user = data.users.find(u => u.email && u.email.toLowerCase() === email.toLowerCase());
  if (!user) {
    console.warn('User not found:', email);
    return;
  }
  const merged = { ...user.user_metadata, custom_role: newRole };
  const { error: upErr } = await admin.auth.admin.updateUserById(user.id, { user_metadata: merged });
  if (upErr) throw upErr;
  console.log(`✅ ${email} → custom_role = ${newRole}`);
}

const emailArg = process.argv[2];
const roleArg = process.argv[3];
if (!emailArg || !roleArg) {
  console.error('Usage: node UpdateUserRoleAction.js <email> <role>');
  process.exit(1);
}
await setCustomRoleAction(emailArg, roleArg);
console.log('🎉  Update complete.');
