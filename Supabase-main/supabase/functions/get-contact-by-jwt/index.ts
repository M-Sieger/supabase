/// <reference types="jsr:@supabase/functions-js/edge-runtime.d.ts" />
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { authorizeRequest } from "../lib/rbac.ts";
import { hubspotFetch, HUBSPOT_CONTACTS_URL } from "../lib/hubspot.ts";
import { CONTACT_PROPERTY_MAP, CONTACT_FRONTEND_TO_HUBSPOT } from "../lib/deal-maps.ts";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json"
};

const CONTACT_FIELDS = ["name", "vorname", "adresse", "plz", "ort", "level", "manager"];
// Nur noch das relevante Profilbild-Feld:
const PROFILE_FIELDS = ["kontakt_profilbild"]; // <-- nur dieses Feld

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return new Response(JSON.stringify({ error: "Only POST allowed" }), { status: 405, headers });

  const auth = await authorizeRequest(req, "getContactByEmail");
  if (auth.error) return new Response(JSON.stringify({ error: auth.error }), { status: 403, headers });
  if (!auth.user?.email) return new Response(JSON.stringify({ error: "No user email found" }), { status: 400, headers });

  // Hole gewünschte Felder + nur das relevante Profilbild-Feld
  var hubspotFields = CONTACT_FIELDS.map(function(frontend) {
    return CONTACT_FRONTEND_TO_HUBSPOT[frontend] || frontend;
  });
  hubspotFields = hubspotFields.concat(PROFILE_FIELDS);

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

    // Mappe HubSpot-Properties auf gewünschte Frontend-Namen
    var mapped: Record<string, unknown> = { id: contact.id };
    for (var i = 0; i < hubspotFields.length; i++) {
      var hubProp = hubspotFields[i];
      if (hubProp === "kontakt_profilbild") {
        if (!mapped["profilbild"] && contact.properties && contact.properties[hubProp]) {
          mapped["profilbild"] = contact.properties[hubProp];
        }
      } else {
        var frontendProp = CONTACT_PROPERTY_MAP[hubProp] || hubProp;
        mapped[frontendProp] = contact.properties && contact.properties[hubProp] !== undefined ? contact.properties[hubProp] : null;
      }
    }

    return new Response(JSON.stringify(mapped), { status: 200, headers });
  } catch (e) {
    return new Response(JSON.stringify({ error: "Failed to get contact", details: e instanceof Error ? e.message : String(e) }), { status: 500, headers });
  }
});