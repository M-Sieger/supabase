/// <reference types="jsr:@supabase/functions-js/edge-runtime.d.ts" />
import {
  DEALSTAGE_ID_TO_LABEL,
  DEALSTAGE_LABEL_TO_ID,
  PROPERTY_MAP,
  DEAL_PROPERTIES,
  CONTACT_PROPERTY_MAP,
} from "./deal-maps.ts";

/**
 * HubSpot API Endpunkte und Hilfsfunktionen für Deals, Kontakte und Dateien.
 * Alle Zugriffe auf HubSpot laufen über diese zentralen Funktionen.
 */

export const HUBSPOT_API_BASE = "https://api.hubapi.com";
export const HUBSPOT_DEALS_URL = `${HUBSPOT_API_BASE}/crm/v3/objects/deals`;
export const HUBSPOT_DEALS_SEARCH_URL = `${HUBSPOT_DEALS_URL}/search`;
export const HUBSPOT_DEALS_BATCH_READ_URL = `${HUBSPOT_DEALS_URL}/batch/read`;
export const HUBSPOT_CONTACTS_URL = `${HUBSPOT_API_BASE}/crm/v3/objects/contacts`;
export const HUBSPOT_FILES_URL = `${HUBSPOT_API_BASE}/files/v3/files`;
const HUBSPOT_TOKEN = Deno.env.get("HUBSPOT_ACCESS_TOKEN") || "";

/**
 * Typdefinitionen für Deals, Kontakte und Dateien.
 */
export type Deal = { id: string } & Record<string, unknown>;
export type Contact = {
  id: string;
  firstname: string | null;
  lastname: string | null;
  email: string | null;
  kontakt_profilbild?: string | null; // Profilbild-URL
};
export type HubspotFileResponse = {
  id: string;
  url: string;
  name: string;
  size: number;
  createdAt: string;
  [k: string]: unknown;
};

/**
 * Erstellt die Standard-Header für HubSpot-API-Requests.
 * @param ct Content-Type (optional)
 */
export const hubspotHeaders = (ct = "application/json") => ({
  Authorization: `Bearer ${HUBSPOT_TOKEN}`,
  ...(ct ? { "Content-Type": ct } : {}),
});

/**
 * Universelle Fetch-Funktion für HubSpot-API.
 * Wandelt Fehler in Exceptions um und parsed JSON automatisch.
 */
export async function hubspotFetch<T>(
  url: string,
  options: RequestInit = {},
  ct = "application/json"
): Promise<T> {
  const headers = { ...hubspotHeaders(ct), ...(options.headers || {}) };
  const resp = await fetch(
    url.startsWith("http") ? url : HUBSPOT_API_BASE + url,
    { ...options, headers }
  );
  const text = await resp.text();
  let data: T;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text as unknown as T;
  }
  if (!resp.ok)
    throw new Error(
      `HubSpot API error (${resp.status}): ${JSON.stringify(data)}`
    );
  return data;
}

/**
 * Sucht Deals anhand der E-Mail und mapped die Properties auf Frontend-Namen.
 * Loggt die rohe HubSpot-API-Response für Debugging.
 */
export async function getDealsByEmail(email: string): Promise<Deal[]> {
  // Dynamische Mappings laden
  const dealstageMap = await getCachedDealstageMap();
  console.log("Dynamic dealstage mapping:", dealstageMap); // Debug-Log
  console.log(
    "Number of dealstage mappings:",
    Object.keys(dealstageMap).length
  ); // Zusätzlicher Debug

  const searchBody = {
    filterGroups: [
      {
        filters: [
          {
            propertyName: "leadquelle_auf_provisionsbasis",
            operator: "CONTAINS_TOKEN",
            value: email.toLowerCase().trim(),
          },
        ],
      },
    ],
    properties: DEAL_PROPERTIES,
    limit: 50,
  };
  const searchData = await hubspotFetch<{
    results: { id: string; properties: Record<string, string | null> }[];
  }>(HUBSPOT_DEALS_SEARCH_URL, {
    method: "POST",
    body: JSON.stringify(searchBody),
  });
  console.log("[getDealsByEmail] Raw searchData:", JSON.stringify(searchData));

  const ids = (searchData.results ?? []).map((d) => d.id);
  if (!ids.length) return [];
  const batchBody = {
    properties: DEAL_PROPERTIES,
    inputs: ids.map((id) => ({ id })),
  };
  const batchData = await hubspotFetch<{
    results: { id: string; properties: Record<string, string | null> }[];
  }>(HUBSPOT_DEALS_BATCH_READ_URL, {
    method: "POST",
    body: JSON.stringify(batchBody),
  });
  console.log("[getDealsByEmail] Raw batchData:", JSON.stringify(batchData));

  return (batchData.results ?? []).map((deal) => {
    const mapped: Deal = { id: deal.id };
    for (const [hubProp, frontendProp] of Object.entries(PROPERTY_MAP)) {
      let value = deal.properties?.[hubProp] ?? null;
      if (hubProp === "dealstage" && typeof value === "string") {
        // Debug: Zeige Original-Wert und Mapping-Ergebnis
        console.log(`Mapping dealstage ${value} to:`, dealstageMap[value]);
        const mappedValue = dealstageMap[value] ?? value;
        console.log(`Result: ${value} -> ${mappedValue}`);
        value = mappedValue;
      }
      // Fix: Provision korrekt mappen (z.B. als Zahl)
      if (frontendProp === "provision" && typeof value === "string") {
        const num = Number(value.replace(",", "."));
        value = isNaN(num) ? value : num.toString();
      }
      mapped[frontendProp] = value;
    }
    return mapped;
  });
}

/**
 * Aktualisiert einen Deal anhand von Frontend-Property-Namen.
 * Wandelt Dealstage-Labels in IDs um.
 */
export async function updateDeal(
  dealId: string,
  properties: Record<string, unknown>
): Promise<Deal> {
  const hubspotProps: Record<string, unknown> = {};
  for (const [frontendProp, value] of Object.entries(properties)) {
    // Vereinfachte Logik: Suche HubSpot-Property-Namen
    const hubProp =
      Object.keys(PROPERTY_MAP).find((k) => PROPERTY_MAP[k] === frontendProp) ||
      frontendProp;
    let propValue = value;
    if (hubProp === "dealstage" && typeof value === "string") {
      propValue = DEALSTAGE_LABEL_TO_ID[value] ?? value;
    }
    hubspotProps[hubProp] = propValue;
  }
  const data = await hubspotFetch<{
    id: string;
    properties: Record<string, string | null>;
  }>(`${HUBSPOT_DEALS_URL}/${dealId}`, {
    method: "PATCH",
    body: JSON.stringify({ properties: hubspotProps }),
  });
  const mapped: Deal = { id: data.id };
  for (const [hubProp, frontendProp] of Object.entries(PROPERTY_MAP)) {
    let value = data.properties?.[hubProp] ?? null;
    if (hubProp === "dealstage" && typeof value === "string") {
      value = DEALSTAGE_ID_TO_LABEL[value] ?? value;
    }
    mapped[frontendProp] = value;
  }
  return mapped;
}

/**
 * Holt einen Kontakt anhand der ID und gibt die wichtigsten Felder zurück.
 */
export async function getContact(contactId: string): Promise<Contact> {
  const contactProperties = Object.keys(CONTACT_PROPERTY_MAP).join(",");
  const data = await hubspotFetch<{
    id: string;
    properties: Record<string, string | null>;
  }>(`${HUBSPOT_CONTACTS_URL}/${contactId}?properties=${contactProperties}`);
  return {
    id: data.id,
    firstname: data.properties.firstname ?? null,
    lastname: data.properties.lastname ?? null,
    email: data.properties.email ?? null,
    kontakt_profilbild: data.properties.kontakt_profilbild ?? null,
  };
}

/**
 * Lädt eine Datei zu HubSpot hoch (z.B. für Profilbilder).
 * @param file Die Datei (z.B. aus einem <input>)
 * @param folderPath Zielordner (optional)
 */
export async function uploadFile(
  file: File,
  folderPath = "uploads"
): Promise<HubspotFileResponse> {
  const form = new FormData();
  form.append("file", file);
  form.append("folderPath", folderPath);
  form.append("overwrite", "false");
  form.append("options", JSON.stringify({ access: "PUBLIC_INDEXABLE" })); // Ändere zu PUBLIC_INDEXABLE
  return await hubspotFetch<HubspotFileResponse>(
    HUBSPOT_FILES_URL,
    { method: "POST", body: form },
    ""
  );
}

/**
 * Wandelt eine Dealstage-ID in das zugehörige Label um.
 */
export function mapDealstageToLabel(dealstageId: string | null): string | null {
  if (!dealstageId) return null;
  return DEALSTAGE_ID_TO_LABEL[dealstageId] ?? dealstageId;
}

/**
 * Wandelt ein Dealstage-Label in die zugehörige ID um.
 */
export function mapLabelToDealstageId(label: string | null): string | null {
  if (!label) return null;
  return DEALSTAGE_LABEL_TO_ID[label] ?? label;
}

/**
 * Holt einen Deal anhand der ID und mapped das Angebot als Array.
 */
export async function getDealById(dealId: string): Promise<Deal> {
  const url = `${HUBSPOT_DEALS_URL}/${dealId}?properties=${DEAL_PROPERTIES.join(
    ","
  )}`;
  const data = await hubspotFetch<{
    id: string;
    properties: Record<string, unknown>;
  }>(url, { method: "GET" });
  const mappedDeal = { id: data.id, ...data.properties } as Deal;
  // Angebot als Array aufbereiten
  const angebotArr =
    typeof mappedDeal.angebot === "string" && mappedDeal.angebot
      ? mappedDeal.angebot
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
      : [];
  return { ...mappedDeal, angebot: angebotArr };
}

/**
 * Holt einen Deal mit allen Properties (inkl. View-Only-Trigger)
 */
export async function getDealByIdWithPermissions(
  dealId: string
): Promise<{ id: string; properties: Record<string, unknown> }> {
  const url = `${HUBSPOT_DEALS_URL}/${dealId}?properties=${DEAL_PROPERTIES.join(
    ","
  )}`;
  return await hubspotFetch<{
    id: string;
    properties: Record<string, unknown>;
  }>(url, { method: "GET" });
}

/**
 * Extrahiert die File-ID aus einer HubSpot-File-URL.
 * Gibt null zurück, wenn keine ID gefunden wird.
 */
export function extractFileIdFromUrl(fileUrl: string): string | null {
  const match =
    fileUrl.match(/\/files\/(\d+)\//) || fileUrl.match(/\/files\/(\d+)\?/);
  return match ? match[1] : null;
}

/**
 * Löscht eine Datei im HubSpot File Manager anhand der URL.
 */
export async function deleteFileByUrl(fileUrl: string): Promise<boolean> {
  const fileId = extractFileIdFromUrl(fileUrl);
  if (!fileId) throw new Error("Could not extract file ID from URL");
  const url = `${HUBSPOT_FILES_URL}/${fileId}`;
  const resp = await fetch(url, {
    method: "DELETE",
    headers: hubspotHeaders(),
  });
  if (!resp.ok) {
    const err = await resp.text();
    throw new Error("Delete failed: " + err);
  }
  return true;
}

/**
 * Aktualisiert einen Kontakt mit beliebigen Properties.
 * @param contactId Die HubSpot-Kontakt-ID
 * @param properties Zu setzende Properties (Frontend-Namen)
 */
export async function updateContact(
  contactId: string,
  properties: Record<string, unknown>
) {
  return await hubspotFetch(`${HUBSPOT_CONTACTS_URL}/${contactId}`, {
    method: "PATCH",
    body: JSON.stringify({ properties }),
  });
}

/**
 * Holt alle assoziierten Kontakte eines Deals inkl. Association Labels.
 * Gibt ein Array mit { id, labels, associationTypeId } zurück.
 */
export async function getAssociatedContactsWithLabels(
  dealId: string
): Promise<{ id: string; labels: string[]; associationTypeId?: number }[]> {
  const url = `${HUBSPOT_API_BASE}/crm/v4/objects/deals/${dealId}/associations/contacts?labels=true`;
  const data = await hubspotFetch<{
    results: {
      toObjectId: string;
      associationTypes: {
        category: string;
        typeId: number;
        label: string | null;
      }[];
    }[];
  }>(url, { method: "GET" });
  return (data.results ?? []).map((a) => ({
    id: a.toObjectId,
    // Sammle alle nicht-leeren Labels aus associationTypes
    labels: (a.associationTypes ?? [])
      .map((t) => t.label)
      .filter((l): l is string => !!l),
    // Optional: falls du die associationTypeId brauchst, nimm die erste typeId
    associationTypeId: a.associationTypes?.[0]?.typeId,
  }));
}

/**
 * Holt den Looker-Link aus dem Kontakt mit passender Email.
 */
export async function getDashboardLinkByEmail(
  email: string
): Promise<string | null> {
  const searchUrl = `${HUBSPOT_CONTACTS_URL}/search`;
  const searchBody = {
    filterGroups: [
      {
        filters: [
          {
            propertyName: "email",
            operator: "EQ",
            value: email.toLowerCase().trim(),
          },
        ],
      },
    ],
    properties: ["partnerportal_dashboard_link"],
    limit: 1,
  };

  try {
    const response = await hubspotFetch<{
      results: Array<{
        id: string;
        properties: Record<string, string | null>;
      }>;
    }>(searchUrl, {
      method: "POST",
      body: JSON.stringify(searchBody),
    });

    if (response.results.length === 0) {
      return null;
    }

    const contact = response.results[0];
    const dashboardLink = contact.properties?.partnerportal_dashboard_link;

    return dashboardLink && dashboardLink.trim() ? dashboardLink.trim() : null;
  } catch {
    return null;
  }
}

/**
 * Holt alle Properties für einen HubSpot-Objekttyp und baut ein Mapping.
 */
export async function getDynamicPropertyMap(
  objectType: "deals" | "contacts"
): Promise<Record<string, string>> {
  const url = `/crm/v3/properties/${objectType}`;
  const data = await hubspotFetch<{
    results: Array<{ name: string; label: string; type: string }>;
  }>(url);

  const map: Record<string, string> = {};
  for (const prop of data.results) {
    // Nutze Label als Frontend-Name, fallback auf name
    map[prop.name] = prop.label || prop.name;
  }
  return map;
}

/**
 * Cached die Property-Mappings für bessere Performance.
 */
const PROPERTY_CACHE = new Map<
  string,
  { data: Record<string, string>; timestamp: number }
>();
const CACHE_TTL = 1000 * 60 * 30; // 30 Minuten

export async function getCachedPropertyMap(
  objectType: "deals" | "contacts"
): Promise<Record<string, string>> {
  const cached = PROPERTY_CACHE.get(objectType);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    return cached.data;
  }

  const fresh = await getDynamicPropertyMap(objectType);
  PROPERTY_CACHE.set(objectType, { data: fresh, timestamp: Date.now() });
  return fresh;
}

/**
 * Holt die Mapping von Dealstage-IDs zu Labels für alle Deals.
 */
export async function getDealstageIdToLabelMap(): Promise<
  Record<string, string>
> {
  try {
    const url = `/crm/v3/pipelines/deals`;
    const data = await hubspotFetch<{
      results: Array<{ stages: Array<{ id: string; label: string }> }>;
    }>(url);

    const map: Record<string, string> = {};
    for (const pipeline of data.results) {
      for (const stage of pipeline.stages || []) {
        if (stage.id && stage.label) {
          map[stage.id] = stage.label;
        }
      }
    }
    return map;
  } catch (error) {
    console.error("Error fetching dealstage mapping:", error);
    return {};
  }
}

// Cache auch für Dealstages
export async function getCachedDealstageMap(): Promise<Record<string, string>> {
  const cached = PROPERTY_CACHE.get("dealstages");
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    return cached.data;
  }

  const fresh = await getDealstageIdToLabelMap();
  PROPERTY_CACHE.set("dealstages", { data: fresh, timestamp: Date.now() });
  return fresh;
}
