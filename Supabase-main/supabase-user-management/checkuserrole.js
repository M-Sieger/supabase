
import process from "node:process";
import 'dotenv/config'; // Load environment variables from .env
import { createClient } from '@supabase/supabase-js';

// Supabase admin client setup
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_KEY;
const admin = createClient(supabaseUrl, supabaseServiceKey);

/**
 * Check and print the custom role for a user by email.
 * @param {string} email - User's email address.
 */
async function checkUserRole(email) {
  // 1. Fetch user by email
  const { data, error } = await admin.auth.admin.listUsers({ query: email });
  if (error) throw error;
  const user = data.users.find(u => u.email.toLowerCase() === email.toLowerCase());
  if (!user) {
    console.warn('User not found:', email);
    return;
  }

  // 2. Print user metadata and custom role
  console.log("User metadata:", user.user_metadata);
  console.log("Extracted Role:", user.user_metadata?.custom_role || user.user_metadata?.role || "Guest");
}

// Example usage
await checkUserRole('testuser@testdomain.de');