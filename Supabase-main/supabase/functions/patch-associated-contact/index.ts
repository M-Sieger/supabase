// PATCHt erlaubte Felder eines mit Deal verknüpften Kontakts (RBAC, analog zu get-associated-contacts)
/// <reference types="jsr:@supabase/functions-js/edge-runtime.d.ts" />
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { authorizeRequest } from "../lib/rbac.ts";
import { hubspotFetch, HUBSPOT_DEALS_URL, HUBSPOT_CONTACTS_URL } from "../lib/hubspot.ts";
import { CONTACT_FRONTEND_TO_HUBSPOT, CONTACT_PROPERTY_MAP } from "../lib/deal-maps.ts";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Allow-Methods": "PATCH, OPTIONS",
  "Content-Type": "application/json"
};

// Nur Frontend-Namen wie im Mapping!
const CONTACT_FIELDS = ["vorname", "name", "email", "phone"];

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "PATCH") return new Response(JSON.stringify({ error: "Only PATCH allowed" }), { status: 405, headers });

  const auth = await authorizeRequest(req, "patchAssociatedContact");
  if (auth.error) {
    console.log("Auth error:", auth.error);
    return new Response(JSON.stringify({ error: auth.error }), { status: 403, headers });
  }

  let body: { dealId?: string; fields?: Record<string, unknown> };
  try { body = await req.json(); } catch {
    console.log("Invalid JSON body");
    return new Response(JSON.stringify({ error: "Invalid JSON body" }), { status: 400, headers });
  }
  const dealId = body && body.dealId;
  const fields = body && body.fields ? body.fields : {};
  console.log("Received body:", body);
  if (!dealId) {
    console.log("Missing dealId");
    return new Response(JSON.stringify({ error: "Missing dealId" }), { status: 400, headers });
  }
  if (!fields || typeof fields !== "object" || Object.keys(fields).length === 0) {
    console.log("Missing or empty fields");
    return new Response(JSON.stringify({ error: "Missing or empty fields" }), { status: 400, headers });
  }

  try {
    // Hole die erste verknüpfte Kontakt-ID zum Deal
    const assocData = await hubspotFetch<{ results?: { id?: string }[] }>(
      `${HUBSPOT_DEALS_URL}/${dealId}/associations/contacts?limit=1`
    );
    console.log("Association data:", assocData);
    const contactId = assocData.results && assocData.results[0] && assocData.results[0].id;
    console.log("Found contactId:", contactId);
    if (!contactId) {
      console.log("No associated contact found");
      return new Response(JSON.stringify({ error: "No associated contact found" }), { status: 404, headers });
    }

    // Nur erlaubte Felder patchen (RBAC)
    const allowedFields = CONTACT_FIELDS.filter(f => (auth.visibleFields || []).includes(f));
    console.log("Allowed fields:", allowedFields);
    const properties: Record<string, unknown> = {};
    for (let i = 0; i < allowedFields.length; i++) {
      const frontendKey = allowedFields[i];
      if (fields[frontendKey] !== undefined) {
        const hubProp = CONTACT_FRONTEND_TO_HUBSPOT[frontendKey] || frontendKey;
        properties[hubProp] = fields[frontendKey];
        console.log(`Mapping field: ${frontendKey} → ${hubProp} =`, fields[frontendKey]);
      }
    }
    console.log("Properties to patch:", properties);

    // PATCH nur, wenn Felder vorhanden sind
    if (Object.keys(properties).length > 0) {
      const patchResp = await hubspotFetch(
        `${HUBSPOT_CONTACTS_URL}/${contactId}`,
        { method: "PATCH", body: JSON.stringify({ properties }) }
      );
      console.log("Patch response:", patchResp);
    } else {
      console.log("No properties to patch");
    }

    // Hole und mappe aktuelle Kontaktdaten zurück (wie get-associated-contacts)
    const hubspotFields = CONTACT_FIELDS.map(f => CONTACT_FRONTEND_TO_HUBSPOT[f] || f).join(",");
    const updatedContact = await hubspotFetch<{ properties?: Record<string, unknown> }>(
      `${HUBSPOT_CONTACTS_URL}/${contactId}?properties=${hubspotFields}`,
      { method: "GET" }
    );
    // Mapping zurück auf Frontend-Namen
    const mapped: Record<string, unknown> = {};
    for (const frontendKey of CONTACT_FIELDS) {
      const hubProp = CONTACT_FRONTEND_TO_HUBSPOT[frontendKey] || frontendKey;
      mapped[frontendKey] = updatedContact.properties && updatedContact.properties[hubProp] !== undefined
        ? updatedContact.properties[hubProp]
        : null;
    }
    console.log("Mapped response:", mapped);
    return new Response(JSON.stringify(mapped), { status: 200, headers });
  } catch (e) {
    console.log("Error in patch-associated-contact:", e);
    return new Response(JSON.stringify({ error: "Failed to patch associated contact", details: e instanceof Error ? e.message : String(e) }), { status: 500, headers });
  }
});