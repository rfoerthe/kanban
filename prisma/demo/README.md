# Beispieldaten: Entwicklung eines CRM-Systems

Die Dateien in diesem Ordner beschreiben ein erfundenes Entwicklungsprojekt. Ein webbasiertes CRM läuft in Version 2.8 bei Kunden, Version 3.0 befindet sich in der Betaphase. Zwei Fachteams und drei IT-Teams arbeiten daran. Alle Personen und Unternehmen sind erfunden.

| Team | Aufgabe | Leitung |
|---|---|---|
| Strategie | Ziele, Preise, Kundenforschung | `katharina.vogt` |
| Umsetzung | Fachkonzepte, Abnahme, Schulung, Einführung beim Kunden | `sabine.krueger` |
| Frontend | Oberfläche | `jonas.reuter` |
| Backend | Geschäftslogik, Daten, Schnittstellen | `andreas.falk` |
| Betrieb | Umgebungen, Auslieferung, Überwachung | `markus.ziegler` |

Jedes Team hat ein eigenes Board. Dazu kommen „CRM 3.0 – Release“ für alle Teams und „CRM 2.x – Wartung“ für die laufende Version. Zwölf Ideen liegen ohne Board im Backlog. Insgesamt entstehen 24 Benutzer, 5 Teams, 7 Boards und 312 Karten.

## Laden

Voraussetzung ist ein vorhandenes Administratorkonto. Wie du es anlegst, steht in der [Installationsanleitung](../../doc/setup.md).

| Ziel | Befehl |
|---|---|
| Lokale Datenbank aus `.env` | `npm run db:demo` |
| Produktion | `npm run db:demo:prod` |

Beide Befehle kennen dieselben Optionen. Sie stehen hinter zwei Bindestrichen, zum Beispiel `npm run db:demo -- --replace`.

| Option | Wirkung |
|---|---|
| `--check` | prüft nur die Dateien und greift auf keine Datenbank zu |
| `--replace` | entfernt die Beispieldaten und lädt sie neu |
| `--remove` | entfernt die Beispieldaten |
| `--yes` | überspringt die Rückfrage |

Ohne Option ändert ein zweiter Aufruf nichts. Er prüft dann, ob die gespeicherten Passwörter zu den Konten passen.

Der lokale Befehl wendet ausstehende Migrationen an und akzeptiert nur Adressen mit `file:`. Der Befehl für die Produktion akzeptiert nur entfernte Datenbanken, führt keine Migrationen aus und fragt vor jeder Änderung nach. Er bricht ab, wenn das Schema der Datenbank nicht zu diesem Stand des Projekts passt. In beiden Fällen gelangen alle Datensätze in einem Schritt in die Datenbank. Bei einem Fehler bleibt sie unverändert.

## Zugangsdaten

Beim ersten Laden erhält jede Person ein eigenes zufälliges Passwort mit 24 Zeichen. Es steht für die lokale Datenbank in `.env.dev` und für die Produktion in `.env.prod`. In der Datenbank liegt nur der Hashwert.

```sh
# lea.hoffmann (Entwicklung)
DEMO_PASSWORD_LEA_HOFFMANN=…
```

Git ignoriert beide Dateien. Bewahre sie außerhalb des Projekts auf, wenn du sie auf mehreren Rechnern brauchst. Vorhandene Passwörter bleiben beim erneuten Laden gültig. Um eines zu ändern, löschst du die Zeile und lädst mit `--replace` neu.

Für die Produktion trägst du in `.env.prod` zusätzlich `TURSO_DATABASE_URL` und `TURSO_AUTH_TOKEN` ein. Der erste Aufruf legt die Datei mit leeren Einträgen an.

## Folgen für ein vorhandenes System

- Die Beispielbenutzer haben die Rolle „Benutzer“. Sie sehen und bearbeiten damit auch alle Boards mit der Sichtbarkeit „Team“ und alle Karten ohne Board.
- Vorhandene Benutzer sehen die sieben Boards nicht, weil deren Zugriff auf die fünf Teams beschränkt ist. Administratoren sehen alle Boards. Die zwölf Ideen im Backlog sehen alle.
- `--replace` und `--remove` löschen auch Karten und Kommentare, die später auf diesen Boards entstanden sind. Der Befehl nennt vorher deren Anzahl.
- Vergebene KAN-Nummern werden nicht erneut verwendet.
- Jeder Lauf hinterlässt einen Eintrag im Verwaltungsprotokoll.
- Drei Karten wiederholen sich. Die tägliche Wartung legt dafür Kopien an. Außerdem erinnert sie im Posteingang an Fristen und archiviert abgeschlossene Karten.

## Aufbau der Dateien

`teams.yaml` enthält Teams und Personen, `boards/` je Board eine Datei und `backlog.yaml` die Ideen ohne Board. Der Dateiname eines Boards ist zugleich seine Kennung.

```yaml
- id: import-zuordnung
  title: Felder beim Import zuordnen
  description: Für jede Spalte der Datei schlägt die Oberfläche ein Feld vor.
  project: 3.0 Datenumstellung
  priority: HIGH
  labels: [Neue Funktion]
  assignee: mateusz.nowak
  created: -26
  due: -1
  flow: [[-14, Entwicklung], [-5, Review, lea.hoffmann], [-3, Test, lea.hoffmann]]
  comments:
    - by: lea.hoffmann
      on: -1
      text: Beim Test mit 60 Spalten springt die Seite nach oben.
```

**Zeitangaben** zählen Arbeitstage ab dem Tag des Ladens. `-5` liegt eine Arbeitswoche zurück, `3` drei Arbeitstage voraus. Die Daten wirken dadurch immer aktuell.

**`flow`** beschreibt den Weg über das Board. Jeder Eintrag nennt Tag, Spalte und auf Wunsch die Person, die verschoben hat. Ohne `flow` bleibt die Karte in der ersten Spalte. Aus dem Weg entstehen Verlauf, Durchlaufzeiten und Benachrichtigungen, so wie die Anwendung sie aufgezeichnet hätte. Automatische Regeln gelten erst für spätere Änderungen.

**Reihenfolge.** Karten einer Spalte erscheinen in der Reihenfolge der Datei.

**Verweise** auf andere Karten schreibst du als `{{kan:betrieb/auslieferung-beta-3}}`. Beim Laden entsteht daraus die KAN-Nummer.

| Feld | Bedeutung |
|---|---|
| `creator` | Ersteller, sonst der Eigentümer des Boards. `Automation` steht für die Wartung |
| `people`, `watchers` | weitere Zuständige und Beobachter |
| `planned`, `due`, `estimate` | geplanter Beginn, Frist und Schätzung in Minuten |
| `checklist`, `checked` | Punkte der Checkliste und Zahl der erledigten Punkte |
| `blocked` | Blockierungen mit `from`, `reason` und, sobald aufgelöst, `to` |
| `time`, `attachments` | Zeiterfassung und Anhänge mit Textinhalt |
| `parent`, `depends` | übergeordnete Karte und Voraussetzungen auf demselben Board |
| `repeat`, `template` | Wiederholung mit `days` und `next`, Vorlage |
| `fields` | eigene Felder, Zahlen in Anführungszeichen |

Prüfe Änderungen mit `npm run db:demo -- --check`. Die Meldung nennt Board, Karte und Fehler. Geprüft wird auch, was die Anwendung sonst beim Arbeiten verhindert, zum Beispiel fehlende Rechte, verbotene Spaltenwechsel oder abgeschlossene Karten mit offener Checkliste.

Die Screenshots der Dokumentation zeigen diese Daten. Nimm sie nach größeren Änderungen mit `npm run screenshots` neu auf. Näheres steht unter [Screenshots](../../doc/setup.md#screenshots) (englisch).
