/// <reference types="jsr:@supabase/functions-js/edge-runtime.d.ts" />
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { uploadFile, updateDeal, HubspotFileResponse, getDealById } from "../lib/hubspot.ts";
import { authorizeRequest } from "../lib/RBAC.ts"; // Korrigierte Groß-/Kleinschreibung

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

// Lädt eine Datei zu HubSpot hoch, verknüpft sie mit einem Deal und gibt alle zugehörigen Dateien zurück (RBAC enforced)
serve(async (req): Promise<Response> => {
  const origin = req.headers.get("origin");
  const HEADERS = getCorsHeaders(origin);

  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: HEADERS });
  if (req.method !== "POST") return new Response(JSON.stringify({ error: "Only POST allowed" }), { status: 405, headers: HEADERS });

  const auth = await authorizeRequest(req, "uploadFileAndAttachToDeal");
  if (auth.error) return new Response(JSON.stringify({ error: auth.error }), { status: 403, headers: HEADERS });
  if (!Array.isArray(auth.allowedActions) || !auth.allowedActions.includes("uploadFileAndAttachToDeal")) {
    return new Response(JSON.stringify({ error: "Not permitted to upload and attach file" }), { status: 403, headers: HEADERS });
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file");
    const dealId = formData.get("dealId");
    if (!(file instanceof File) || typeof dealId !== "string")
      return new Response(JSON.stringify({ error: "Missing file or dealId" }), { status: 400, headers: HEADERS });

    // Hole existierende Dateien aus dem Deal (auftragsbestatigung kann Array oder String sein)
    const deal = await getDealById(dealId);
    let auftragsbestatigungArr: string[] = [];
    if (deal.auftragsbestatigung) {
      if (Array.isArray(deal.auftragsbestatigung)) {
        auftragsbestatigungArr = deal.auftragsbestatigung.filter((x): x is string => typeof x === "string");
      } else if (typeof deal.auftragsbestatigung === "string") {
        auftragsbestatigungArr = [deal.auftragsbestatigung];
      }
    }

    // Neue Datei hochladen und zur Liste hinzufügen
    const hubspotFile: HubspotFileResponse = await uploadFile(file);
    auftragsbestatigungArr.push(hubspotFile.id); // Speichere die File-ID, nicht die URL

    // Update Deal mit allen File-IDs im Feld auftragsbestatigung
    const updatedDeal = await updateDeal(dealId, { auftragsbestatigung: auftragsbestatigungArr.join(",") });

    // Hole die signed URL für die neue Datei
    let signedUrl: string | null = null;
    try {
      const signedUrlResp = await fetch(
        `https://api.hubapi.com/files/v3/files/${hubspotFile.id}/signed-url`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${Deno.env.get("HUBSPOT_ACCESS_TOKEN")}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({ size: "original", expires_in: 86400 })
        }
      );
      if (signedUrlResp.ok) {
        const signedUrlData = await signedUrlResp.json();
        signedUrl = signedUrlData.url;
      }
    } catch (err) {
      signedUrl = null;
    }

    return new Response(
      JSON.stringify({
        success: true,
        fileUrl: signedUrl,
        fileId: hubspotFile.id,
        files: auftragsbestatigungArr,
        updatedDeal
      }),
      { status: 200, headers: HEADERS }
    );
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : typeof e === "string" ? e : "Unknown error";
    return new Response(JSON.stringify({ error: "Upload or update failed", details: message }), { status: 500, headers: HEADERS });
  }
});