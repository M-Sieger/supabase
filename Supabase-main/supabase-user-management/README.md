# Supabase User Management

Dieses Verzeichnis enthält Hilfsskripte und Tools zur Verwaltung von Supabase-Usern, insbesondere zur Vergabe und Prüfung von Rollen (custom_role) über die Supabase-Admin-API.

---

## Enthaltene Skripte

| Datei                        | Zweck                                                                                   |
|------------------------------|----------------------------------------------------------------------------------------|
| `UpdateUserRoles.js`         | Setzt für eine Liste von Usern (per Email) eine neue Rolle (`custom_role`) im User-Metadata-Feld. |
| `UpdateUserRoleAction.js`    | Setzt für einen einzelnen User (per Email & Rolle als Argumente) die Rolle – für CLI & GitHub Actions geeignet. |
| `checkuserrole.js`           | Gibt die aktuelle Rolle (`custom_role`) eines Users per Email aus.                     |
| `fetchmeta.js`               | Gibt die vollständigen User-Metadaten eines Users per Email aus.                       |

Alle Skripte nutzen die Supabase-Admin-API und benötigen die Umgebungsvariablen `SUPABASE_URL` und `SUPABASE_SERVICE_KEY` (z.B. in `.env`).

---

## Nutzung (lokal)

1. **.env Datei anlegen**  
   Beispiel:
   ```
   SUPABASE_URL=https://<your-project>.supabase.co
   SUPABASE_SERVICE_KEY=your-service-role-key
   ```

2. **Abhängigkeiten installieren**  
   ```bash
   npm install @supabase/supabase-js
   ```

3. **Beispiele:**
   - Rolle für mehrere User setzen:  
     ```bash
     node UpdateUserRoles.js
     ```
   - Rolle für einen User setzen:  
     ```bash
     node UpdateUserRoleAction.js user@email.de EKD
     ```
   - Rolle eines Users prüfen:  
     ```bash
     node checkuserrole.js
     ```
   - Metadaten eines Users anzeigen:  
     ```bash
     node fetchmeta.js
     ```

---

## GitHub Actions Workflow

Im Verzeichnis `.github/workflows/` befindet sich ein Workflow (`main.yml`), der das Skript `UpdateUserRoleAction.js` nutzt, um automatisiert per GitHub Action einem User eine Rolle zuzuweisen.

**Ablauf:**
- Workflow kann manuell (workflow_dispatch) gestartet werden.
- Benötigt zwei Eingaben: `email` und `role`.
- Nutzt die Secrets `SUPABASE_URL` und `SUPABASE_SERVICE_KEY` aus den GitHub Repository-Secrets.
- Führt das Skript aus und gibt eine Erfolgsmeldung aus.

**Beispiel-Aufruf in GitHub UI:**  
- Starte den Workflow manuell und gib Email & Rolle an.

**Workflow-Logik (vereinfacht):**
```yaml
- run: node supabase-user-management/UpdateUserRoleAction.js ${{ github.event.inputs.email }} ${{ github.event.inputs.role }}
  env:
    SUPABASE_URL: ${{ secrets.SUPABASE_URL }}
    SUPABASE_SERVICE_KEY: ${{ secrets.SUPABASE_SERVICE_KEY }}
```

---

## Hinweise

- Die Skripte sind für Admin-Zugriff gedacht (Service Key!).
- Änderungen an Rollen wirken sich direkt auf die Authentifizierung und Berechtigungen im Partnerportal aus.
- Für produktive Nutzung: Zugriff auf die Skripte und Secrets einschränken.
