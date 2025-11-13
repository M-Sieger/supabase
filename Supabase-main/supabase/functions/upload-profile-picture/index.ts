/// <reference types="jsr:@supabase/functions-js/edge-runtime.d.ts" />
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { uploadFile, updateContact, deleteFileByUrl, hubspotFetch, HUBSPOT_CONTACTS_URL } from "../lib/hubspot.ts";
import { authorizeRequest } from "../lib/rbac.ts";

const ALLOWED_ORIGINS = ["https://360volt.de", "https://360-volt.de"];

function getCorsHeaders(origin: string | null): Record<string, string> {
  const allowedOrigin = origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Credentials": "true",
    "Content-Type": "application/json"
  };
}

// Profilbild-Upload: ersetzt das alte Bild und löscht die alte Datei
serve(async (req): Promise<Response> => {
  const origin = req.headers.get("origin");
  const HEADERS = getCorsHeaders(origin);

  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: HEADERS });
  if (req.method !== "POST") return new Response(JSON.stringify({ error: "Only POST allowed" }), { status: 405, headers: HEADERS });

  const auth = await authorizeRequest(req, "uploadProfilePicture");
  if (auth.error) return new Response(JSON.stringify({ error: auth.error }), { status: 403, headers: HEADERS });
  if (!auth.user?.email) return new Response(JSON.stringify({ error: "No user email found" }), { status: 400, headers: HEADERS });

  try {
    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File))
      return new Response(JSON.stringify({ error: "Missing file" }), { status: 400, headers: HEADERS });

    // Suche Kontakt anhand der E-Mail
    const searchBody = {
      filterGroups: [{ filters: [{ propertyName: "email", operator: "EQ", value: auth.user.email }] }],
      properties: ["kontakt_profilbild"],
      limit: 1
    };
    const searchResult = await hubspotFetch<{ results?: { id: string; properties: Record<string, unknown> }[] }>(
      `${HUBSPOT_CONTACTS_URL}/search`,
      { method: "POST", body: JSON.stringify(searchBody) }
    );
    const contact = searchResult.results?.[0];
    if (!contact) return new Response(JSON.stringify({ error: "Contact not found" }), { status: 404, headers: HEADERS });

    const previousUrl = typeof contact.properties?.kontakt_profilbild === "string" ? contact.properties.kontakt_profilbild : null;

    // Bild hochladen und Kontakt aktualisieren
    const hubspotFile = await uploadFile(file);
    await updateContact(contact.id, { kontakt_profilbild: hubspotFile.url });

    // Altes Bild löschen, falls vorhanden und unterschiedlich
    if (previousUrl && previousUrl !== hubspotFile.url) {
      try { await deleteFileByUrl(previousUrl); } catch { /* ignore delete errors */ }
    }

    return new Response(JSON.stringify({ success: true, fileUrl: hubspotFile.url }), { status: 200, headers: HEADERS });
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : typeof e === "string" ? e : "Unknown error";
    return new Response(JSON.stringify({ error: "Upload or update failed", details: message }), { status: 500, headers: HEADERS });
  }
});