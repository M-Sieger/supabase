// permissions.ts

import {
  PROPERTY_MAP,
  CONTACT_PROPERTY_MAP,
  DEALSTAGE_ID_TO_LABEL,
  EKD_CONFIG,
} from "./deal-maps.ts";

/**
 * Hilfsfunktion: mapped eine Liste von Frontend-Feldern auf die HubSpot-API-Felder.
 */
function frontendFields(fields: string[], map: Record<string, string>) {
  return fields.map((f) => map[f] ?? f);
}

/**
 * Standard-Aktionen und Felder für Admins (alle Rechte).
 * Andere Rollen erben davon und überschreiben nur, was abweicht.
 */
const DEFAULT_ACTIONS = [
  "getDealDetails",
  "getSingleDeal",
  "patchContact",
  "patchAssociatedContact",
  "uploadFileAndAttachToDeal",
  "uploadProfilePicture",
  "getAssociatedContactDetails",
  "getContactByEmail",
  "getWidgetLink",
  "updateDeal",
];

const DEFAULT_FIELDS = [
  ...frontendFields(
    [
      "dealname",
      "createdate",
      "dealstage",
      "amount",
      "closedate",
      "leadquelle_auf_provisionsbasis",
      "objekt___stadt",
      "objekt___plz",
      "objekt___adresse",
      "angebot",
      "sensitiveinfo",
      "provision",
      "hs_v2_date_entered_736707306",
      "partnerportal_dashboard_link",
      "auftragsbestatigung", // <-- Added for "auftragsbestatigung" field
    ],
    PROPERTY_MAP
  ),
  ...frontendFields(
    [
      "firstname",
      "lastname",
      "address",
      "zip",
      "city",
      "provisionsstufe",
      "manager_strukturvertrieb",
      "kontakt_profilbild",
    ],
    CONTACT_PROPERTY_MAP
  ),
  "profilbild",
  "vorname",
  "name",
  "email",
  "phone",
];

/**
 * EKD: wie Admin, aber ohne "sensitiveinfo" und mit eingeschränkten Dealstages.
 */
const EKD_FORBIDDEN_FIELDS = ["sensitiveinfo"];
const EKD_FIELDS = DEFAULT_FIELDS.filter(
  (f) => !EKD_FORBIDDEN_FIELDS.includes(f)
);

/**
 * Guest: sehr eingeschränkte Sichtbarkeit.
 */
const GUEST_FIELDS = [
  ...frontendFields(["dealname", "createdate"], PROPERTY_MAP),
  ...frontendFields(["kontakt_profilbild"], CONTACT_PROPERTY_MAP),
];

/**
 * Rollenbasierte Berechtigungen:
 * - Admin: alle Rechte und Felder
 * - EKD: wie Admin, aber ohne sensible Felder und mit limitierten Dealstages
 * - Guest: nur Leserechte auf wenige Felder
 */
export const ROLE_PERMISSIONS: Record<
  string,
  {
    allowedActions: string[];
    visibleFields: string[];
  }
> = {
  Admin: {
    allowedActions: DEFAULT_ACTIONS,
    visibleFields: DEFAULT_FIELDS,
  },
  EKD: {
    allowedActions: DEFAULT_ACTIONS,
    visibleFields: EKD_FIELDS,
  },
  Guest: {
    allowedActions: ["getDealDetails"],
    visibleFields: GUEST_FIELDS,
  },
};

// ========================================
// DEAL-SPEZIFISCHE PERMISSIONS (NEU)
// ========================================

export interface DealPermissions {
  allowedDealstages: string[];
  editableFields: string[];
  viewOnly: boolean;
}

/**
 * Berechnet die Deal-Permissions basierend auf Rolle und Deal-Eigenschaften
 */
export function calculateDealPermissions(
  role: string,
  dealProperties: Record<string, unknown>,
  dealstageMap?: Record<string, string>
): DealPermissions {
  // Admin hat alle Rechte (case-insensitive check)
  if (role.toLowerCase() === "admin") {
    return {
      allowedDealstages: Object.values(DEALSTAGE_ID_TO_LABEL),
      editableFields: Object.values(PROPERTY_MAP),
      viewOnly: false,
    };
  }

  // EKD-spezifische Logik (case-insensitive check)
  if (role.toLowerCase() === "ekd") {
    return {
      allowedDealstages: [
        // Verwende dynamische Labels statt statische
        ...(dealstageMap
          ? Object.values(dealstageMap).filter((label) =>
              [
                "Verloren",
                "Projekt unbestimmt verschoben",
                "Kunde wartet",
              ].some(
                (staticLabel) =>
                  label.toLowerCase().includes(staticLabel.toLowerCase()) ||
                  staticLabel.toLowerCase().includes(label.toLowerCase())
              )
            )
          : []),
        // Fallback auf statische Labels falls Mapping fehlt
        "Verloren",
        "Projekt unbestimmt verschoben",
        "Kunde wartet",
      ].filter((value, index, self) => self.indexOf(value) === index), // Remove duplicates
      editableFields: ["dealstage", "stadt", "plz", "strasse"],
      viewOnly: false,
    };
  }

  // Fallback für unbekannte Rollen (Guest etc.)
  return {
    allowedDealstages: [],
    editableFields: [],
    viewOnly: true,
  };
}
