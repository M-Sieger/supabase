/// <reference types="jsr:@supabase/functions-js/edge-runtime.d.ts" />

import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { getAssociatedContactsWithLabels, HUBSPOT_CONTACTS_URL, hubspotFetch } from "../lib/hubspot.ts";
import { authorizeRequest } from "../lib/rbac.ts";

// Gibt den ersten verknüpften Kontakt eines Deals zurück (RBAC enforced)
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json"
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return new Response(JSON.stringify({ error: "Only POST allowed" }), { status: 405, headers });

  const auth = await authorizeRequest(req, "getAssociatedContactDetails");
  if (auth.error || !auth.allowedActions?.includes("getAssociatedContactDetails"))
    return new Response(JSON.stringify({ error: auth.error || "Not permitted" }), { status: 403, headers });

  try {
    const { dealId } = await req.json();
    if (!dealId) {
      console.log("[get-associated-contacts] Missing dealId in request body");
      return new Response(JSON.stringify({ error: "Missing dealId" }), { status: 400, headers });
    }

    // Hole alle assoziierten Kontakte inkl. Labels
    const associations = await getAssociatedContactsWithLabels(dealId);
    console.log(`[get-associated-contacts] Associations for dealId ${dealId}:`, JSON.stringify(associations));

    let contactId: string | undefined;

    if (associations.length === 1) {
      contactId = associations[0].id;
    } else if (associations.length > 1) {
      const match = associations.find(a =>
        a.associationTypeId === 3 &&
        Array.isArray(a.labels) &&
        a.labels.includes("Kunde")
      );
      contactId = match?.id ?? associations[0].id;
    }

    if (!contactId) {
      return new Response(JSON.stringify({}), { status: 200, headers });
    }

    const contact = await hubspotFetch<{ properties?: Record<string, unknown> }>(
      `${HUBSPOT_CONTACTS_URL}/${contactId}?properties=firstname,lastname,email,phone`
    );
    const responsePayload = contact.properties ?? {};

    return new Response(JSON.stringify(responsePayload), { status: 200, headers });
  } catch (e) {
    console.error("[get-associated-contacts] Error:", e);
    return new Response(JSON.stringify({ error: "Failed to get associated contact", details: e instanceof Error ? e.message : String(e) }), { status: 500, headers });
  }
});