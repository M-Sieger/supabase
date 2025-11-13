/// <reference types="jsr:@supabase/functions-js/edge-runtime.d.ts" />
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { getDealsByEmail } from "../lib/hubspot.ts";
import { authorizeRequest } from "../lib/rbac.ts";
import { getDynamicDealMapping } from "../lib/deal-maps.ts";

// Gibt alle Deals für den authentifizierten User zurück (RBAC enforced)
const headers = {
  "Content-Type": "application/json",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

serve(async (req) => {
  if (req.method === "OPTIONS")
    return new Response(null, { status: 204, headers });
  if (req.method !== "POST")
    return new Response(
      JSON.stringify({ error: "Only POST requests allowed" }),
      { status: 405, headers }
    );

  const auth = await authorizeRequest(req, "getDealDetails");
  if (auth.error || !auth.allowedActions?.includes("getDealDetails"))
    return new Response(
      JSON.stringify({ error: auth.error || "Not permitted" }),
      { status: 403, headers }
    );
  if (!auth.user?.email)
    return new Response(
      JSON.stringify({ error: "User information is missing" }),
      { status: 400, headers }
    );

  try {
    // Dynamisches Mapping laden (falls nötig für Property-Transformation)
    const dynamicMapping = await getDynamicDealMapping();
    console.log(
      "Loaded dynamic property mapping:",
      Object.keys(dynamicMapping).length,
      "properties"
    );

    const deals = await getDealsByEmail(auth.user.email);
    return new Response(JSON.stringify(deals), { status: 200, headers });
  } catch (e) {
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : String(e) }),
      { status: 500, headers }
    );
  }
});
