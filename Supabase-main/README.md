# Partnerportal – Übersicht & Architektur

Dieses Monorepo enthält alle Kernkomponenten des Partnerportals:  
- **Supabase Edge Functions** (Business-Logik & API)
- **Elementskit Widgets** (Frontend-Module für WordPress/Elementor)
- **User Management Tools** (Admin-Skripte & Automatisierung)

Jede Komponente ist in einem eigenen Unterordner mit eigener README dokumentiert.

---

## Architektur-Überblick

**1. Supabase Functions**  
- Liegen im Ordner `supabase/`
- Enthalten die gesamte serverseitige Logik (Authentifizierung, RBAC, Datenzugriff, HubSpot-Integration, Datei-Uploads etc.)
- Werden als Supabase Edge Functions bereitgestellt
- Dokumentation: [`supabase/README.md`](./supabase/README.md)

**2. Elementskit Widgets**  
- Liegen im Ordner `elementskit-widgets/`
- Modular aufgebaute Frontend-Komponenten für das Partnerportal (Login, Dashboard, Deal-Ansicht, Uploads etc.)
- Werden in WordPress/Elementor eingebunden
- Kommunizieren direkt mit Supabase (SDK & Functions)
- Dokumentation: [`elementskit-widgets/README.md`](./elementskit-widgets/README.md)

**3. Supabase User Management**  
- Liegt im Ordner `supabase-user-management/`
- Enthält Node.js-Skripte zur Verwaltung von User-Rollen und Metadaten (z.B. Rollenzuweisung, Metadaten-Check)
- Inklusive GitHub Actions Workflow für automatisierte Rollenzuweisung
- Dokumentation: [`supabase-user-management/README.md`](./supabase-user-management/README.md)

---

## Zusammenspiel der Komponenten

- **Frontend (Widgets)** nutzt Supabase SDK & Functions für Auth, Daten und Uploads.
- **Edge Functions** kapseln die Business-Logik, prüfen Authentifizierung/Rollen und sprechen ggf. externe APIs (z.B. HubSpot) an.
- **User Management** dient der Admin-Verwaltung von Usern/Rollen und kann automatisiert (z.B. via GitHub Actions) genutzt werden.

---

## Einstieg & Weiterführendes

- Für Details zur Entwicklung, Struktur und Nutzung siehe die jeweiligen READMEs in den Unterordnern.
- Die wichtigsten Umgebungsvariablen und Setup-Schritte sind in den jeweiligen Komponenten-READMEs beschrieben.
- Änderungen an Rollen oder Logik wirken sich direkt auf die Zugriffsrechte und das Verhalten im Partnerportal aus.

---

**Tipp:**  
Starte mit der README der Komponente, an der du arbeiten möchtest:
- [Supabase Functions](./supabase/README.md)
- [Elementskit Widgets](./elementskit-widgets/README.md)
- [User Management](./supabase-user-management/README.md)
