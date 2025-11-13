/// <reference types="jsr:@supabase/functions-js/edge-runtime.d.ts" />
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { authorizeRequest } from "../lib/RBAC.ts";
import {
  getDealByIdWithPermissions,
  hubspotFetch,
  getCachedDealstageMap,
  getCachedPropertyMap,
} from "../lib/hubspot.ts";
import { calculateDealPermissions } from "../lib/permissions.ts";

const HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

// Hilfsfunktion: File-ID zu echter CDN-URL über signed URL
async function fileIdToUrl(fileId: string): Promise<string | null> {
  try {
    console.log(`[fileIdToUrl] Processing fileId: ${fileId}`);

    // Schritt 1: Verwende GET statt POST für signed URL
    const signedUrlData = await hubspotFetch<{
      url?: string;
      signedUrl?: string;
    }>(`/files/v3/files/${fileId}/signed-url`, { method: "GET" });
    const signedUrl = signedUrlData.url || signedUrlData.signedUrl;
    if (!signedUrl) {
      return null;
    }
    const response = await fetch(signedUrl, {
      method: "HEAD",
      redirect: "manual",
    });
    if (response.status >= 300 && response.status < 400) {
      const cdnUrl = response.headers.get("Location");
      return cdnUrl;
    }
    return signedUrl;
  } catch (error) {
    return null;
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS")
    return new Response(null, { status: 204, headers: HEADERS });
  if (req.method !== "POST") return json({ error: "Only POST allowed" }, 405);

  const auth = await authorizeRequest(req, "getSingleDeal");
  if (auth.error || !auth.allowedActions?.includes("getSingleDeal")) {
    return json({ error: auth.error || "Not permitted" }, 403);
  }

  try {
    const { id } = await req.json();
    if (!id) return json({ error: "Missing deal ID" }, 400);

    // Dynamische Mappings laden
    const [dealstageMap, propertyMap] = await Promise.all([
      getCachedDealstageMap(),
      getCachedPropertyMap("deals"),
    ]);

    // 1. Deal von HubSpot laden
    const hubspotDeal = await getDealByIdWithPermissions(id);
    if (!hubspotDeal) return json({ error: "Deal not found" }, 404);

    // 2. Sicherheitsüberprüfung: Darf der User diesen Deal sehen? (EKD-Check)
    if (auth.role && auth.role.toLowerCase() === "ekd") {
      const leadSource =
        typeof hubspotDeal.properties?.leadquelle_auf_provisionsbasis ===
        "string"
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

    // 3. Berechne Permissions basierend auf Rolle
    const permissions = calculateDealPermissions(
      auth.role!,
      hubspotDeal.properties || {}
    );

    // Erweitere allowedDealstages um das aktuelle Stadium (dynamisch)
    const currentDealstage = hubspotDeal.properties?.dealstage;
    if (typeof currentDealstage === "string") {
      const currentLabel = dealstageMap[currentDealstage] ?? currentDealstage;
      if (!permissions.allowedDealstages.includes(currentLabel)) {
        permissions.allowedDealstages.push(currentLabel);
      }
    }

    // 4. Map HubSpot properties to frontend field names (dynamisch)
    const dealResponse: Record<string, unknown> = {
      id: hubspotDeal.id,
      ...permissions, // allowedDealstages, editableFields, viewOnly
    };

    // Nur für diese Felder File-IDs umwandeln
    const fileFields = ["angebot", "auftragsbestatigung"];

    // Mapping von HubSpot-Property zu Frontend-Property
    const hubspotToFrontend: Record<string, string> = {
      dealstage: "dealstage",
      objekt___stadt: "stadt",
      objekt___plz: "plz",
      objekt___adresse: "strasse",
    };

    // Verwende dynamisches Property-Mapping mit Frontend-Namen
    for (const [hubProp, label] of Object.entries(propertyMap)) {
      const frontendProp = hubspotToFrontend[hubProp] || hubProp; // Verwende Mapping oder HubSpot-Name
      let value = hubspotDeal.properties?.[hubProp] ?? null;

      if (hubProp === "dealstage" && typeof value === "string") {
        value = dealstageMap[value] ?? value;
      }

      if (fileFields.includes(frontendProp)) {
        // Falls das Property eine durch Komma getrennte Liste ist, prüfe jedes Element
        if (typeof value === "string" && value.includes(",")) {
          const arr = value.split(",").map((v) => v.trim());
          // File-IDs (nur Ziffern) werden zu echten URLs aufgelöst
          const resolvedUrls = await Promise.all(
            arr.map(async (v) =>
              /^\d+$/.test(v) ? (await fileIdToUrl(v)) || v : v
            )
          );
          value = resolvedUrls.join(",");
        } else if (typeof value === "string" && /^\d+$/.test(value)) {
          const url = await fileIdToUrl(value);
          value = url || value;
        }
      }
      dealResponse[frontendProp] = value;
    }

    return json(dealResponse);
  } catch (e) {
    console.error("[get-single-deal] Error:", e);
    return json(
      {
        error: "Failed to get deal",
        details: e instanceof Error ? e.message : String(e),
      },
      500
    );
  }
});

function json(obj: unknown, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: HEADERS });
}
