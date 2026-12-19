# Bennotiert

Schnelle To-do-Liste fürs Handy. Läuft als installierbare Web-App (PWA), funktioniert offline und speichert alles lokal auf dem Gerät. Kein Konto, kein Server.

## Funktionen
- Neue Aufgabe in zwei Sekunden: Feld unten, Enter. Oder per Mikrofon-Knopf diktieren (Chrome auf Android, braucht Internet).
- Mehrere Listen, Aufgaben abhaken, löschen (mit „Rückgängig“), per Ziehen umsortieren.
- Sicherung als Datei speichern und wieder laden.

## Auf dem Android-Handy installieren
1. Öffne die Adresse der App in **Chrome**.
2. Menü „⋮“ → **App installieren** (oder „Zum Startbildschirm hinzufügen“).
3. Starte die App über das Icon. Beim ersten Diktieren fragt Android nach dem Mikrofon.
4. Speichere regelmäßig eine Sicherung: Menü „⋯“ → „Sicherung und App“. Die Daten liegen nur auf dem Handy.

## Entwickeln
```
npm install
npm run dev        # Entwicklungsserver (Handy im selben WLAN: Adresse aus der Ausgabe)
npm test           # Tests
npm run typecheck
npm run build      # erzeugt dist/ inkl. Service Worker
```

## Veröffentlichen (GitHub Pages)
Einmalig in den Repository-Einstellungen unter **Settings → Pages → Source: „GitHub Actions“** wählen. Danach veröffentlicht `.github/workflows/veroeffentlichen.yml` bei jedem Push auf `main` automatisch, nachdem Typprüfung und Tests bestanden sind. Die Adresse steht anschließend im Workflow-Lauf und unter Settings → Pages.

Hinweis: GitHub Pages gibt es für **private** Repositories nur in bezahlten Tarifen. Bei einem kostenlosen Konto muss das Repository öffentlich sein. Das ist unkritisch, weil im Code keine Zugangsdaten und keine Nutzerdaten stehen.

## Technik
Vite, Preact, TypeScript, IndexedDB (`idb`), Vitest. Daten: `src/db.ts`, Spracheingabe: `src/sprache.ts`, Sortieren: `src/sortieren.ts`, Sicherung: `src/sicherung.ts`, Service Worker: `scripts/sw.template.js` (wird beim Build von `vite.config.ts` erzeugt).
