// PATCHt erlaubte Kontakt-Felder für den User (RBAC, Mapping auf HubSpot-Namen)
/// <reference types="jsr:@supabase/functions-js/edge-runtime.d.ts" />
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { authorizeRequest } from "../lib/rbac.ts";
import { hubspotFetch, HUBSPOT_CONTACTS_URL } from "../lib/hubspot.ts";
import { CONTACT_PROPERTY_MAP, CONTACT_FRONTEND_TO_HUBSPOT } from "../lib/deal-maps.ts";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Allow-Methods": "PATCH, OPTIONS",
  "Content-Type": "application/json"
};

const CONTACT_FIELDS = ["name", "vorname", "adresse", "plz", "ort", "level", "manager"];
const PROFILE_FIELDS = ["hs_avatar_url", "hs_avatar_filemanager_key"];

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "PATCH") return new Response(JSON.stringify({ error: "Only PATCH allowed" }), { status: 405, headers });

  const auth = await authorizeRequest(req, "patchContact");
  if (auth.error) return new Response(JSON.stringify({ error: auth.error }), { status: 403, headers });
  if (!auth.user?.email) return new Response(JSON.stringify({ error: "No user email found" }), { status: 400, headers });

  let body: { fields?: Record<string, unknown> };
  try { body = await req.json(); } catch { return new Response(JSON.stringify({ error: "Invalid JSON body" }), { status: 400, headers }); }
  const fields = body && body.fields ? body.fields : {};
  if (!fields || typeof fields !== "object" || Object.keys(fields).length === 0) {
    return new Response(JSON.stringify({ error: "Missing or empty fields" }), { status: 400, headers });
  }

  // Suche Kontakt-ID per Email
  const hubspotFields = CONTACT_FIELDS.map(function(frontend) {
    return CONTACT_FRONTEND_TO_HUBSPOT[frontend] || frontend;
  }).concat(PROFILE_FIELDS);

  try {
    const searchBody = {
      filterGroups: [{ filters: [{ propertyName: "email", operator: "EQ", value: auth.user.email }] }],
      properties: hubspotFields,
      limit: 1
    };
    const searchUrl = `${HUBSPOT_CONTACTS_URL}/search`;
    const searchResult = await hubspotFetch<{ results?: { id: string; properties: Record<string, unknown> }[] }>(
      searchUrl,
      { method: "POST", body: JSON.stringify(searchBody) }
    );
    const contact = searchResult.results && searchResult.results[0];
    if (!contact) return new Response(JSON.stringify({ error: "Contact not found" }), { status: 404, headers });

    // Nur erlaubte Felder patchen
    const allowedFields = CONTACT_FIELDS.filter(f => (auth.visibleFields || []).includes(f));
    const properties: Record<string, unknown> = {};
    for (let i = 0; i < allowedFields.length; i++) {
      const frontendKey = allowedFields[i];
      if (fields[frontendKey] !== undefined) {
        const hubProp = CONTACT_FRONTEND_TO_HUBSPOT[frontendKey] || frontendKey;
        properties[hubProp] = fields[frontendKey];
      }
    }

    // PATCH nur, wenn Felder vorhanden sind
    if (Object.keys(properties).length > 0) {
      await hubspotFetch(
        `${HUBSPOT_CONTACTS_URL}/${contact.id}`,
        { method: "PATCH", body: JSON.stringify({ properties }) }
      );
    }

    // Hole und mappe aktuelle Kontaktdaten zurück
    const updatedContact = await hubspotFetch<{ id: string; properties: Record<string, unknown> }>(
      `${HUBSPOT_CONTACTS_URL}/${contact.id}?properties=${hubspotFields.join(",")}`,
      { method: "GET" }
    );
    var mapped: Record<string, unknown> = { id: updatedContact.id };
    for (var i = 0; i < hubspotFields.length; i++) {
      var hubProp = hubspotFields[i];
      if (hubProp === "hs_avatar_url" || hubProp === "hs_avatar_filemanager_key") {
        if (!mapped["profilbild"] && updatedContact.properties && updatedContact.properties[hubProp]) {
          mapped["profilbild"] = updatedContact.properties[hubProp];
        }
      } else {
        var frontendProp = CONTACT_PROPERTY_MAP[hubProp] || hubProp;
        mapped[frontendProp] = updatedContact.properties && updatedContact.properties[hubProp] !== undefined ? updatedContact.properties[hubProp] : null;
      }
    }

    return new Response(JSON.stringify(mapped), { status: 200, headers });
  } catch (e) {
    return new Response(JSON.stringify({ error: "Failed to patch contact", details: e instanceof Error ? e.message : String(e) }), { status: 500, headers });
  }
});