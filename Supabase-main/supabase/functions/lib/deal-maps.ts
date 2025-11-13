// Zentrale Mappings für alle Deal-Properties und Dealstages.
// Diese Datei stellt sicher, dass Frontend und Backend konsistent mit HubSpot-Feldern arbeiten.

/**
 * PROPERTY_MAP:
 * Mapping von HubSpot-Property-Namen auf die im Frontend verwendeten Namen.
 * Beispiel: HubSpot "dealname" → Frontend "dealname"
 */
export const PROPERTY_MAP: Record<string, string> = {
  dealname: "dealname",
  createdate: "createdate",
  dealstage: "dealstage",
  amount: "amount",
  closedate: "closedate",
  leadquelle_auf_provisionsbasis: "leadquelle_auf_provisionsbasis",
  objekt___stadt: "stadt",
  objekt___plz: "plz",
  objekt___adresse: "strasse",
  angebot: "angebot",
  sensitiveinfo: "sensitiveinfo",
  provision: "provision",
  hs_v2_date_entered_736707306: "angebot_angenommen_datum", // Trigger für View-Only
  partnerportal_dashboard_link: "partnerportal_dashboard_link", // Neues Feld
  auftragsbestatigung: "auftragsbestatigung", // Neues Feld hinzugefügt
};

/**
 * FRONTEND_TO_HUBSPOT:
 * Umgekehrtes Mapping: Frontend-Name → HubSpot-Property-Name.
 */
export const FRONTEND_TO_HUBSPOT: Record<string, string> = Object.fromEntries(
  Object.entries(PROPERTY_MAP).map(([hub, front]) => [front, hub])
);

/**
 * DEAL_PROPERTIES:
 * Liste aller relevanten Deal-Properties (HubSpot-Namen).
 */
export const DEAL_PROPERTIES = [
  ...Object.keys(PROPERTY_MAP),
  "partnerportal_dashboard_link",
];

/**
 * DEALSTAGE_ID_TO_LABEL:
 * Mapping von Dealstage-IDs (HubSpot) auf lesbare Labels.
 */
export const DEALSTAGE_ID_TO_LABEL: Record<string, string> = {
  appointmentscheduled: "Zu Bearbeiten (Erstkontakt)",
  "1019668708": "Zu Bearbeiten (Wiedervorlage)",
  "735590873": "Telefongespräch vereinbart",
  decisionmakerboughtin: "Anfrage für vor Ort Treffen verschicken",
  contractsent: "Vor Ort Treffen vereinbart",
  closedwon: "Angebot erstellen",
  closedlost: "Verloren",
  "758109384": "Wartebereich",
  "735590872": "Anfrage zum Kennenlernen verschicken",
  "735590874": "Projekt unbestimmt verschoben",
  "759112411": "Angebot ist bereit",
  "1081693412": "Nachbearbeitung (Angebot)",
  "736707305": "Angebot abgeschickt",
  "1022715098": "Antwort von Kunden überfällig",
  "873111278": "Kunde wartet",
  "736707306": "Angebot Angenommen",
  "1794331865": "Projekt Angenommen",
  "2473886963": "Auftrag On-Hold",
  "736707307": "Durchführung terminiert",
  "736707308": "In Duchführung",
  "736707309": "Durchführung abgeschlossen",
  "738488531": "Schlussrechnung ",
  "1662799092": "Projekt Abgeschlossen",
  "736707311": "Verloren",
  "892222190": "Projekt unbestimmt verschoben",
};

/**
 * EKD-spezifische Konfiguration für Deal-Permissions
 */
export const EKD_CONFIG = {
  // Dealstage-Labels, die EKD zusätzlich zum aktuellen Status setzen darf
  ALLOWED_DEALSTAGE_LABELS: [
    "Verloren",
    "Projekt unbestimmt verschoben",
    "Kunde wartet",
  ],

  // Felder, die EKD editieren darf (wenn nicht view-only)
  EDITABLE_FIELDS: ["dealstage", "stadt", "plz", "strasse"],

  // HubSpot-Feld, das View-Only-Modus triggert
  VIEW_ONLY_TRIGGER_FIELD: "hs_v2_date_entered_736707306",
};

/**
 * Korrigiere die bestehenden EKD_ALLOWED_DEALSTAGE_IDS
 */
export const EKD_ALLOWED_DEALSTAGE_IDS = [
  "closedlost", // Verloren
  "892222190", // Projekt unbestimmt verschoben
];

/**
 * DEALSTAGE_ID_TO_LABEL_EKD:
 * Gefiltertes Mapping für EKD-Rolle – enthält nur erlaubte Dealstages.
 */
export const DEALSTAGE_ID_TO_LABEL_EKD: Record<string, string> =
  Object.fromEntries(
    Object.entries(DEALSTAGE_ID_TO_LABEL).filter(([id]) =>
      EKD_ALLOWED_DEALSTAGE_IDS.includes(id)
    )
  );

/**
 * DEALSTAGE_LABEL_TO_ID:
 * Umgekehrtes Mapping: Label → Dealstage-ID.
 */
export const DEALSTAGE_LABEL_TO_ID: Record<string, string> = Object.fromEntries(
  Object.entries(DEALSTAGE_ID_TO_LABEL).map(([id, label]) => [label, id])
);

/**
 * CONTACT_PROPERTY_MAP:
 * Mapping von HubSpot-Kontaktfeldern auf Frontend-Namen.
 */
export const CONTACT_PROPERTY_MAP: Record<string, string> = {
  firstname: "vorname",
  lastname: "name",
  address: "adresse",
  zip: "plz",
  city: "ort",
  provisionsstufe: "level",
  manager_strukturvertrieb: "manager",
  kontakt_profilbild: "profilbild",
};

/**
 * CONTACT_FRONTEND_TO_HUBSPOT:
 * Umgekehrtes Mapping: Frontend-Kontaktfeld → HubSpot-Kontaktfeld.
 */
export const CONTACT_FRONTEND_TO_HUBSPOT: Record<string, string> =
  Object.fromEntries(
    Object.entries(CONTACT_PROPERTY_MAP).map(([hub, front]) => [front, hub])
  );

/**
 * Lädt das dynamische Mapping direkt aus HubSpot.
 */
export async function getDynamicDealMapping(): Promise<Record<string, string>> {
  try {
    const { getCachedPropertyMap } = await import("./hubspot.ts");
    return await getCachedPropertyMap("deals");
  } catch (error) {
    console.error("Failed to load dynamic deal mapping:", error);
    throw new Error("Could not load deal properties from HubSpot");
  }
}

export async function getDynamicContactMapping(): Promise<
  Record<string, string>
> {
  try {
    const { getCachedPropertyMap } = await import("./hubspot.ts");
    return await getCachedPropertyMap("contacts");
  } catch (error) {
    console.error("Failed to load dynamic contact mapping:", error);
    throw new Error("Could not load contact properties from HubSpot");
  }
}
