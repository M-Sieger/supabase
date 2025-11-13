# Übersicht: Supabase Functions – Struktur & Einstieg für Entwickler

Dieses Verzeichnis enthält alle Supabase Edge Functions für das Partnerportal. Die Functions kapseln die komplette Business-Logik für Authentifizierung, Deals, Kontakte, Datei-Uploads und mehr.

---

## Struktur & Ablauf (Überblick)

**Ablauf für einen Request:**

1. **Frontend-Widget** sendet Request (meist mit JWT im Header)
2. **Supabase Function** prüft Authentifizierung & Rolle (RBAC)
3. **Business-Logik** (z.B. Deals laden, Kontakt speichern, Datei-Upload)
4. **Antwort** an das Frontend (meist JSON)

**Wichtige Bereiche:**

- **RBAC & Auth:** Zentrale Autorisierung in `lib/RBAC.ts`
- **Mappings:** Einheitliche Feldnamen zwischen Frontend & HubSpot in `lib/deal-maps.ts`
- **Permissions:** Rollen- und Feldberechtigungen in `lib/permissions.ts`
- **HubSpot-API:** Zentrale API-Calls in `lib/hubspot.ts`
- **CORS:** Standard-Header in `lib/cors.ts`

---

## Ordner- & Dateistruktur

Jede Function liegt in einem eigenen Unterordner mit einer `index.ts`:

```
functions/
  get-dealdetails/
    index.ts
  get-single-deal/
    index.ts
  patch-dealdetails/
    index.ts
  patch-contact/
    index.ts
  upload-file/
    index.ts
  upload-profile-picture/
    index.ts
  ...
  lib/
    RBAC.ts
    permissions.ts
    deal-maps.ts
    hubspot.ts
    cors.ts
```

---

## Wichtige Functions & Endpoints

| Zweck / Funktion                | Endpoint-URL (relativ zu Supabase)                | Beschreibung                        |
|----------------------------------|---------------------------------------------------|-------------------------------------|
| Deals laden                     | `/functions/v1/get-dealdetails`                   | Alle Deals für User                 |
| Einzeldeal laden                | `/functions/v1/get-single-deal`                   | Details zu einem Deal               |
| Deal-Details speichern          | `/functions/v1/patch-dealdetails`                 | Deal bearbeiten (RBAC)              |
| Kontakt laden                   | `/functions/v1/get-contact-by-jwt`                | Eigene Kontaktdaten                 |
| Kontakt speichern               | `/functions/v1/patch-contact`                     | Kontakt bearbeiten                  |
| Datei-Upload zu Deal            | `/functions/v1/upload-file`                       | Datei an Deal anhängen              |
| Profilbild-Upload               | `/functions/v1/upload-profile-picture`            | Profilbild ersetzen                 |
| Google Looker Studio Widget     | `/functions/v1/google-looker-studio-widget`       | Dashboard-Link für User             |
| Verknüpfte Kontakte zu Deal     | `/functions/v1/get-associated-contacts`           | Kontakte zu Deal abrufen            |
| Verknüpften Kontakt bearbeiten  | `/functions/v1/patch-associated-contact`          | Kontakt zu Deal bearbeiten          |

---

## Supabase Setup & Entwicklung

**Voraussetzungen:**

- Node.js & Deno installiert
- Zugriff auf Supabase-Projekt (URL & ANON KEY)
- HubSpot API Key als Umgebungsvariable

**Wichtige Umgebungsvariablen:**

- `SUPABASE_URL` – Deine Supabase-Instanz
- `SUPABASE_ANON_KEY` – Public Key für Supabase
- `HUBSPOT_ACCESS_TOKEN` – API-Token für HubSpot

**Lokales Testen:**

1. Supabase CLI installieren:  
   `npm install -g supabase`
2. Projekt initialisieren (falls noch nicht geschehen):  
   `supabase init`
3. Functions lokal starten:  
   `supabase functions serve --env-file .env.local`
4. Requests mit JWT im Header senden (z.B. via Postman oder Frontend)

**Deployment:**

- Deployment erfolgt über Supabase CLI oder GitHub Actions.
- Functions werden automatisch auf Supabase Edge deployed.

---

## Tipps für Entwickler

- **RBAC:** Jede Function prüft die Rolle und Rechte des Users. Siehe `lib/RBAC.ts`.
- **Mappings:** Immer die Mappings aus `lib/deal-maps.ts` nutzen, um Feldnamen konsistent zu halten.
- **Fehlerbehandlung:** Functions geben immer einheitliche JSON-Fehlerobjekte zurück.
- **CORS:** Standardmäßig sind alle Origins erlaubt, ggf. für Produktion anpassen.
- **Logging:** Nutze `console.log` für Debugging, Logs sind in Supabase Functions UI sichtbar.
- **Testing:** Teste Functions lokal mit echten JWTs und realistischen Requests (z.B. via Postman). Schreibe bei komplexer Logik Unit-Tests für Hilfsfunktionen (z.B. in `lib/`).
- **Code-Struktur:** Teile wiederverwendbare Logik in eigene Dateien im `lib/`-Ordner aus. Halte die `index.ts` pro Function möglichst schlank.
- **Namensgebung:** Benenne Functions und Felder sprechend und konsistent.

---

## Typischer Workflow für Entwicklung & Deployment

1. **Lokale Entwicklung**
   - Functions lokal starten:  
     `supabase functions serve --env-file .env.local`
   - Mit Tools wie Postman oder dem Frontend testen.
2. **Deployment**
   - Neue oder geänderte Functions deployen:  
     `supabase functions deploy <function-name>`
   - Alle Functions auf einmal deployen:  
     `supabase functions deploy --all`
   - Nach dem Deployment stehen die Functions sofort unter `/functions/v1/<function-name>` zur Verfügung.
3. **Testing & Debugging**
   - Logs findest du in der Supabase Functions UI oder via CLI:  
     `supabase functions logs <function-name>`
   - Fehler immer als JSON-Objekt zurückgeben, damit das Frontend sie auswerten kann.

---

**Beispiel für eine neue Function:**
```
my-new-function/
  index.ts
```
- Im Code immer `authorizeRequest` für Authentifizierung nutzen.
- Business-Logik in eigene Dateien auslagern, wenn sie mehrfach gebraucht wird.

---

**Weitere Infos:**
- [Supabase Functions Doku](https://supabase.com/docs/guides/functions)