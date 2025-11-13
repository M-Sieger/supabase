/// <reference types="jsr:@supabase/functions-js/edge-runtime.d.ts" />
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { authorizeRequest } from "../lib/rbac.ts";
import { updateDeal, getDealByIdWithPermissions } from "../lib/hubspot.ts";
import { FRONTEND_TO_HUBSPOT, DEALSTAGE_LABEL_TO_ID } from "../lib/deal-maps.ts";
import { calculateDealPermissions } from "../lib/permissions.ts"; // <-- GEÄNDERT: von deal-permissions zu permissions

// PATCHt erlaubte Deal-Felder für den User (RBAC, gibt erlaubte Dealstages mit zurück)
const HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Allow-Methods": "PATCH, OPTIONS",
  "Content-Type": "application/json",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: HEADERS });
  if (req.method !== "PATCH") return json({ error: "Only PATCH allowed" }, 405);

  let body: { dealId?: string; fields?: Record<string, unknown> };
  try { body = await req.json(); } catch { return json({ error: "Invalid JSON body" }, 400); }
  const { dealId, fields } = body || {};
  if (!dealId || typeof dealId !== "string") return json({ error: "Missing or invalid dealId" }, 400);
  if (!fields || typeof fields !== "object" || Object.keys(fields).length === 0) return json({ error: "Missing or empty fields" }, 400);

  const auth = await authorizeRequest(req, "updateDeal");
  if (auth.error) return json({ error: auth.error }, 403);

  try {
    // 1. Deal laden für Permissions-Check
    const hubspotDeal = await getDealByIdWithPermissions(dealId);
    if (!hubspotDeal) return json({ error: "Deal not found" }, 404);

    // 2. Permissions berechnen
    const permissions = calculateDealPermissions(auth.role!, hubspotDeal.properties || {});
    
    // 3. View-Only Check
    if (permissions.viewOnly) {
      return json({ error: "Deal is view-only and cannot be modified" }, 403);
    }

    // 4. Nur erlaubte Felder verarbeiten
    const properties: Record<string, unknown> = {};
    for (const [frontendKey, val] of Object.entries(fields)) {
      if (!permissions.editableFields.includes(frontendKey)) {
        console.log(`[patch-dealdetails] Field "${frontendKey}" not editable for role "${auth.role}"`);
        continue;
      }
      
      const hubProp = FRONTEND_TO_HUBSPOT[frontendKey] || frontendKey;
      
      // Spezialbehandlung für Dealstage: Label zu ID + Erlaubte Status prüfen
      if (hubProp === "dealstage" && typeof val === "string") {
        // Prüfe, ob der gewünschte Status erlaubt ist
        if (!permissions.allowedDealstages.includes(val)) {
          return json({ 
            error: `Dealstage "${val}" is not allowed for your role`, 
            allowedDealstages: permissions.allowedDealstages 
          }, 400);
        }
        properties[hubProp] = DEALSTAGE_LABEL_TO_ID[val] ?? val;
      } else {
        properties[hubProp] = val;
      }
    }

    // 4a. Sicherheitsüberprüfung: Darf der User diesen Deal bearbeiten? (EKD-Check)
    if (auth.role && auth.role.toLowerCase() === "ekd") {
      const leadSource = typeof hubspotDeal.properties?.leadquelle_auf_provisionsbasis === "string"
        ? hubspotDeal.properties.leadquelle_auf_provisionsbasis
        : "";
      if (
        !leadSource ||
        !auth.user ||
        !auth.user.email ||
        !leadSource.toLowerCase().includes(auth.user.email.toLowerCase().trim())
      ) {
        return json({ error: "Deal not found or access denied" }, 404);
      }
    }

    if (Object.keys(properties).length === 0) {
      return json({ error: "No permitted fields to update" }, 400);
    }

    console.log(`[patch-dealdetails] Updating deal ${dealId} with properties:`, properties);

    // 5. Update durchführen
    const updated = await updateDeal(dealId, properties);
    return json({ 
      success: true, 
      updated, 
      permissions: {
        allowedDealstages: permissions.allowedDealstages,
        editableFields: permissions.editableFields,
        viewOnly: permissions.viewOnly
      }
    });

  } catch (e) {
    const errMsg = e instanceof Error ? e.message : String(e);
    const errStack = e instanceof Error && e.stack ? e.stack : undefined;
    console.error("HubSpot update failed:", errMsg, errStack);
    return json({ error: "HubSpot update failed", details: errMsg }, 502);
  }
});

function json(obj: unknown, status = 200) {
  // Gibt JSON-Response mit Status und Headern zurück
  return new Response(JSON.stringify(obj), { status, headers: HEADERS });
}