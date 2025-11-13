/// <reference types="jsr:@supabase/functions-js/edge-runtime.d.ts" />
import { createClient, User as SupabaseUser } from 'jsr:@supabase/supabase-js';
import { ROLE_PERMISSIONS } from './permissions.ts';

/**
 * Initialisiert den Supabase-Client mit Umgebungsvariablen.
 * Wirft einen Fehler, wenn die Variablen nicht gesetzt sind.
 */
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") || "";

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  throw new Error("Supabase URL or ANON KEY is not defined in environment variables.");
}

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

/**
 * AuthResult beschreibt das Ergebnis der Autorisierung.
 * - user: Das Supabase-User-Objekt (falls gefunden)
 * - role: Die effektive Rolle des Users (z.B. Admin, EKD, Guest)
 * - allowedActions: Liste erlaubter Aktionen für diese Rolle
 * - visibleFields: Liste sichtbarer Felder für diese Rolle
 * - error: Fehlerbeschreibung (falls Autorisierung fehlschlägt)
 */
export interface AuthResult {
  user?: SupabaseUser;
  role?: string;
  allowedActions?: string[];
  visibleFields?: string[];
  error?: string;
}

/**
 * Ermittelt die effektive Rolle eines Users.
 * Priorisiert das Feld "custom_role" in den User-Metadaten,
 * fällt zurück auf "role" oder "Guest", falls nichts gesetzt ist.
 *
 * @param user - Das Supabase-User-Objekt
 * @returns Die bestimmte Rolle als String
 */
function getUserEffectiveRole(user: SupabaseUser): string {
  // @ts-ignore: user_metadata ist auf SupabaseUser vorhanden
  const customRole = user?.user_metadata?.custom_role;
  const fallbackRole = user?.user_metadata?.role;
  // Rolle immer als lowercase zurückgeben, dann im Mapping groß/klein-unabhängig suchen
  return (customRole || fallbackRole || "Guest").toLowerCase();
}

/**
 * authorizeRequest prüft die Autorisierung eines Requests:
 * - Extrahiert das Bearer-Token aus dem Authorization-Header
 * - Holt den User über Supabase Auth
 * - Ermittelt die Rolle des Users
 * - Prüft, ob die Rolle die gewünschte Aktion ausführen darf (falls angegeben)
 * - Gibt User, Rolle, erlaubte Aktionen, sichtbare Felder oder einen Fehler zurück
 *
 * @param req - Der eingehende HTTP-Request
 * @param requiredAction - (Optional) Die Aktion, die erlaubt sein muss (z.B. "patchContact")
 * @returns Ein AuthResult-Objekt mit User, Rolle, erlaubten Aktionen, sichtbaren Feldern oder Fehler
 */
export async function authorizeRequest(
  req: Request,
  requiredAction?: string
): Promise<AuthResult> {
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return { error: "Missing or invalid Authorization header" };
    }
    const token = authHeader.split(" ")[1];
    if (!token) {
      return { error: "Token extraction failed" };
    }

    // User aus Supabase Auth holen
    const { data: { user }, error } = await supabase.auth.getUser(token);
    if (error || !user) {
      return { error: "Invalid token or user not found" };
    }

    // Rolle und Berechtigungen bestimmen
    const role = getUserEffectiveRole(user);
    // Suche Rolle case-insensitive im Mapping
    const permissions = Object.entries(ROLE_PERMISSIONS).find(
      ([key]) => key.toLowerCase() === role
    )?.[1];
    if (!permissions) {
      return { error: `User role "${role}" is not recognized`, role };
    }

    // Prüfen, ob die Aktion erlaubt ist
    if (requiredAction && !permissions.allowedActions.includes(requiredAction)) {
      return {
        error: `User not authorized for the action: ${requiredAction}`,
        role,
        allowedActions: permissions.allowedActions,
        visibleFields: permissions.visibleFields
      };
    }

    // Erfolgreiche Autorisierung
    return {
      user,
      role,
      allowedActions: permissions.allowedActions,
      visibleFields: permissions.visibleFields
    };

  } catch (err) {
    return { error: err instanceof Error ? err.message : "Authorization failed" };
  }
}