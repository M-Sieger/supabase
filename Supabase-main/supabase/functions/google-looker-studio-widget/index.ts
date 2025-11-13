// Gibt einen gemappten Looker Studio Embed-Link für eine User-Email zurück (JWT Auth, Mapping als Konstante)
/// <reference types="jsr:@supabase/functions-js/edge-runtime.d.ts" />
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { authorizeRequest } from "../lib/rbac.ts";
import { getDashboardLinkByEmail } from "../lib/hubspot.ts";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json"
};

// Fallback Mapping für Emails, die nicht in HubSpot gefunden werden
const FALLBACK_EMAIL_TO_LOOKER_LINK: Record<string, string> = {
  "admin@360volt.de": "https://lookerstudio.google.com/embed/reporting/admin-dashboard/page/main",
  // Weitere Fallback-Links falls nötig...
};

// Hilfsfunktion: Wandelt /reporting/ in /embed/reporting/ um, falls nötig
function toEmbedLink(link: string): string {
  if (!link) return link;
  return link.replace(
    "://lookerstudio.google.com/reporting/",
    "://lookerstudio.google.com/embed/reporting/"
  );
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return new Response(JSON.stringify({ error: "Only POST allowed" }), { status: 405, headers });

  const auth = await authorizeRequest(req, "getWidgetLink");
  if (auth.error) {
    return new Response(JSON.stringify({ error: auth.error }), { status: 403, headers });
  }
  
  const email = auth.user?.email;
  const role = auth.role;

  if (!email) {
    return new Response(JSON.stringify({ error: "No user email found" }), { status: 400, headers });
  }

  // 1. Versuche Link aus HubSpot-Kontakt zu holen
  const hubspotLink = await getDashboardLinkByEmail(email);
  if (hubspotLink) {
    const embedLink = toEmbedLink(hubspotLink);
    return new Response(JSON.stringify({ 
      link: embedLink,
      source: "hubspot",
      originalLink: hubspotLink
    }), { status: 200, headers });
  }

  // 2. Fallback auf statisches Mapping
  const fallbackLink = FALLBACK_EMAIL_TO_LOOKER_LINK[email];
  if (fallbackLink) {
    const embedLink = toEmbedLink(fallbackLink);
    return new Response(JSON.stringify({ 
      link: embedLink,
      source: "fallback",
      originalLink: fallbackLink
    }), { status: 200, headers });
  }

  // 3. Kein Link gefunden
  return new Response(JSON.stringify({ 
    error: "No Looker Studio link found for this email",
    email,
    role
  }), { status: 404, headers });
});