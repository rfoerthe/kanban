# Kanban im Team einsetzen

Dieses Handbuch führt vom ersten Board über die tägliche Arbeit bis zur Auswertung. Es erklärt, welche Regeln die Anwendung durchsetzt, welche Entscheidungen das Team trifft und welche Daten für Prognosen zur Verfügung stehen.

## Den Ablauf einrichten

Wähle unter **Boards → Neues Board** den Standardablauf oder eine Vorlage. Ein neues Teamboard ist für alle Konten sichtbar. Bei einem eingeschränkten Board erhalten zunächst nur globale Administratoren Zugriff.

1. Benenne die Spalten passend zu eurem Prozess. Über die **Arbeitsphase** legst du fest, ob eine Spalte geplante, laufende oder abgeschlossene Arbeit enthält. Mehrere Spalten können dieselbe Phase haben.
2. Trage unter **Board-Optionen → Workflow-Einstellungen** die Abschlusskriterien ein. Sie erscheinen auf dem Board. Vereinbart eine erwartete Durchlaufzeit und die dazugehörige Wahrscheinlichkeit. Bei einem Ziel von fünf Tagen werden laufende Karten nach vier Tagen hervorgehoben.
3. Setze ein WIP-Limit für die laufende Arbeit auf dem Board. Unter **Kapazitätsgruppen** kannst du zum Beispiel Entwicklung und Review zusammen auf fünf Karten begrenzen. Zusätzlich kann Review ein eigenes Limit von zwei Karten haben.
4. Wähle **Limit durchsetzen**, wenn bei voller Kapazität keine weitere Karte hinzukommen darf. Ohne Haken erscheint ein Hinweis. Karten innerhalb derselben Gruppe können zwischen den zugehörigen Spalten wechseln. Archivierte und gelöschte Karten belegen keinen Platz.
5. Lege unter **Spalte bearbeiten → Übergangsregeln und Kriterien** zulässige Quellspalten fest. Ohne Auswahl ist jeder Zugang möglich. Ein- und Ausgangskriterien sind sichtbare Texte. Bei aktivierter Prüfung der Voraussetzungen verhindern offene Checklistenpunkte, Blockierungen, unerledigte Unteraufgaben und Abhängigkeiten den Eintritt. In Spalten mit Eingangsbeschränkung können Karten nicht direkt erstellt werden.
6. Markiere Wartephasen, wenn du Wartezeiten später getrennt auswerten möchtest.

Die Spaltenreihenfolge allein schränkt Übergänge nicht ein. Titel ändern den Status nicht. Beim Ändern der Arbeitsphase einer Spalte wechseln alle aktiven Karten in dieser Spalte gemeinsam die Phase. Entferne vor dem Löschen einer Spalte alle Verweise aus Regeln, Gruppen und zulässigen Quellen. Auch archivierte Karten und Karten im Papierkorb müssen die Spalte verlassen.

## Arbeit auswählen und planen

- **Aufgaben → Backlog** zeigt offene Aufgaben ohne Board. Die Pfeile ändern ihre Reihenfolge. Die Board-Auswahl übernimmt eine Karte in die erste Spalte. Über **In Spalte verschieben** wählst du die Zielspalte ausdrücklich.
- **Planung** zeigt geplante Starts, Fristen und den nächsten Wiederholungstermin im Kalender. Die Zeitachse zeichnet den Zeitraum vom geplanten Start bis zur Fälligkeit. Orange markiert Aufgaben mit offenen Abhängigkeiten. Ein Klick öffnet die Aufgabe.
- **Übersicht** bündelt deine offenen Aufgaben, fällige und überfällige Arbeit, Blockierungen sowie den Aktivitätsverlauf. Die Zahlen führen direkt zur gefilterten Aufgabenliste.
- **Aufgaben** lässt sich nach Titel, Priorität, Zuständigkeit, Fälligkeit oder Aktualisierung sortieren. Klicke auf eine Priorität, um sie direkt zu ändern. Mit den Kontrollkästchen kannst du mehrere Aufgaben gemeinsam zuweisen, priorisieren oder archivieren. Wenn sich eine der Aufgaben zwischenzeitlich geändert hat, bleibt die gesamte Auswahl unverändert.

Mit **Strg+K** oder **⌘K** durchsuchst du Boards, Aufgaben, Kommentare und Labels. Auf einem Board fokussiert **/** die Suche. **N** öffnet die Erfassung in der ersten verfügbaren Spalte. Die Griffe unterstützen Maus, Touch und Tastatur. **Esc** bricht einen laufenden Drag ab.

## Karten bearbeiten

Ein Klick auf den Titel öffnet die Detailseite. Über das kleine Seitenpanel-Symbol neben der KAN-Nummer bleiben Board und Ansicht erhalten. Die Nummer ist im gesamten Arbeitsbereich eindeutig.

- Bearbeite Titel, Beschreibung, Priorität, primäre Zuständigkeit und Fälligkeit im Aufgabeneditor. Beschreibungen und Kommentare unterstützen Markdown mit Vorschau. Lade Bilder als Anhänge hoch. Fremde Bilder aus Markdown werden nicht automatisch geladen.
- Nutze **Planung, Wiederholung und eigene Felder** für Projekt, geplanten Start, Schätzung in Minuten, eigene Textfelder, wiederkehrende Arbeit und die Kennzeichnung als Aufgabenvorlage. Kopien übernehmen die Checkliste mit offenen Punkten. Diskussionen, Zeiteinträge, Dateianhänge und Wiederholungszeitpläne werden nicht dupliziert.
- Unter **Unteraufgaben und Abhängigkeiten** erstellst du ein Kind in der ersten Planungsphase oder suchst nach Titel beziehungsweise KAN-Nummer. „Übergeordnete Aufgabe“ verknüpft die aktuelle Karte als Kind. „Abhängig von“ beschreibt eine Voraussetzung. Aufgaben dürfen höchstens eine übergeordnete Aufgabe haben. Zyklen werden abgelehnt.
- Zusätzliche Zuständige werden bei persönlichen Filtern und im Dashboard einbezogen. Über **Aufgabe beobachten** kannst du Änderungen auch ohne Zuweisung verfolgen. Kommentare mit `@benutzername` benachrichtigen Personen mit Zugriff.
- Für eine Blockierung verlangt das Aufgabenmenü einen Grund. Die Karte verbleibt in ihrer Phase und zählt weiter zum WIP. Beim Aufheben endet das Blockierungsintervall.
- **Zeiterfassung** speichert manuell gebuchte Minuten und Notizen. Darunter erscheint die automatisch gemessene Verweildauer je Phase. Anhänge sind auf 2 MiB pro Datei begrenzt. Ein Download prüft die aktuelle Berechtigung erneut.

Die Filter und die kompakte Darstellung reduzieren die sichtbaren Karten. Für WIP-Limits zählt die vollständige Spalte. Swimlanes gruppieren nach Personen, Priorität, Labels oder Projekt. Bei mehreren Labels oder Zuständigen kann eine Karte in mehreren Zeilen erscheinen. Verwende dort das Aufgabenmenü zum Verschieben. Über das Lesezeichen speicherst du deine Filter privat oder teilst sie als Bearbeiter mit dem Board. Sterne sortieren favorisierte Boards nach oben.

## Zusammenarbeit und Rechte

Globale Administratoren richten Konten, Teams, Vorlagen und Integrationen ein. Ein **Board-Administrator** darf sein Board umbenennen, Spalten und Regeln verwalten und gewöhnliche Mitglieder berechtigen. Den Wechsel der Sichtbarkeit, die Ernennung weiterer Board-Administratoren, das Löschen des Boards und den Export der Board-Datei übernimmt ein globaler Administrator.

Die direkte Rolle einer Person hat Vorrang. Teamfreigaben erweitern den Zugriff auf eingeschränkte Boards. Globale Betrachter erhalten keine Schreibrechte. Beim Entzug des Zugriffs werden betroffene Zuweisungen und Beobachtungen bereinigt. Bei einem Boardwechsel folgt die Sichtbarkeit der Aufgabe einschließlich Kommentaren, Dateien und Verlauf dem Zielboard. Aufgabenverknüpfungen bleiben innerhalb eines Boards. Aus eingeschränkten Boards können nur globale Administratoren Aufgaben herauslösen.

Unter **Verwaltung** erstellst du Teams und einmalige Einladungslinks. Ein Link gilt sieben Tage. Jeder mit dem Link kann ihn einmal verwenden. Gib ihn nur an die vorgesehene Person weiter. Bestehende Benutzer melden sich zuerst an und öffnen dann den Link. Neue Konten erhalten zusätzlich Zugriff auf alle Teamboards. Das Verwaltungsprotokoll enthält unter anderem Änderungen an Rollen, Einladungen, Board-Struktur, Regeln und Schnittstellen.

Der **Posteingang** zeigt Zuweisungen, Änderungen, Erwähnungen und Erinnerungen an offene Aufgaben. Die Webanwendung aktualisiert sichtbare Änderungen über Server-Sent Events. Die Überprüfung findet etwa alle zwei Sekunden statt. Der Stream enthält nur einen Prüfwert des sichtbaren Stands. Die Anwendung lädt die Daten anschließend mit den aktuellen Berechtigungen.

## Archiv, Papierkorb und Übertragung

Archivierte und gelöschte Karten sind schreibgeschützt. **Wiederherstellen** hängt sie an die ursprüngliche Spalte an und berücksichtigt aktuelle Workflow-Regeln und WIP-Limits. Eine endgültige Löschung im Papierkorb ist globalen Administratoren vorbehalten. Sie entfernt auch Anhänge, Diskussionen, Zeitbuchungen und die Kartenhistorie.

Unter **Boards → Vorlagen und Transfer** speicherst du den Ablauf ohne Karten als Vorlage. Der JSON-Export umfasst Spalten, WIP-Gruppen, Aufgaben einschließlich Archiv und Papierkorb, Labels, Kommentare, Anhänge, Verknüpfungen, Zeitbuchungen, Verlauf, Regeln und direkte Mitglieder. Behandle diese Datei vertraulich.

Beim Import entsteht immer ein neues eingeschränktes Board mit neuen KAN-Nummern. Die Datei darf höchstens 32 MiB und 5.000 Karten enthalten. Für gehostete Installationen können kleinere Übertragungsgrenzen gelten. Die Optionen für Personen und Zeitpläne sind zunächst aus.

- Bei aktivierter Übernahme von Mitgliedern erfolgt der Abgleich über Benutzernamen. Prüfe deshalb, ob die Konten in der Zielinstallation dieselben Personen bezeichnen. Board-Administratoren erhalten zunächst Bearbeitungsrechte. Personen mit reiner Aufgabenzuweisung erhalten Leserechte. Unbekannte Konten werden nicht angelegt.
- Die zweite Option übernimmt Wiederholungen, automatische Archivierung und den Aktivierungszustand der Regeln. Regeln mit einer nicht auflösbaren Zielperson werden ausgelassen.
- Teamfreigaben, persönliche Ansichten, Beobachtungen, Zugangsdaten, Anmeldesitzungen und externe Ziele sind installationsgebunden. Sichere für eine vollständige Wiederherstellung der Installation zusätzlich die Datenbank.

## Kennzahlen lesen

Die vier zentralen Kennzahlen orientieren sich am Kanban Guide.[^1] Die Auswertung verwendet UTC-Tagesgrenzen und wahlweise 7, 14, 30, 90 oder 180 Tage.

| Kennzahl | Berechnung |
|---|---|
| Work in Progress | Gegenwärtig begonnene, offene Arbeit ohne Archiv und Papierkorb |
| Durchsatz | Anzahl der Abschlüsse im gewählten Zeitraum |
| Aufgabenalter | Zeit seit dem Beginn einer laufenden Aufgabe |
| Durchlaufzeit | Vergangene Zeit zwischen Arbeitsbeginn und Abschluss |
| Lieferzeit | Zeit zwischen Erstellung und Abschluss |
| Wartezeit | Summe der beobachteten Zeit in markierten Wartephasen |
| Blockierungsdauer | Summe der beobachteten Zeitintervalle nach Blockierungsgrund |

Beim ersten Wechsel in eine aktive Phase beginnt die Messung. Der Wechsel zwischen aktiven Spalten setzt die Uhr nicht zurück. Die Rückkehr in die Planung beendet den aktuellen Arbeitsversuch. Eine Wiedereröffnung kann einen neuen Zyklus und einen weiteren Abschluss erzeugen. Karten ohne belegten Start zählen beim Abschluss zum Durchsatz. Ihre Durchlaufzeit bleibt unbekannt. Für bestehende Daten beginnt die Beobachtung frühestens mit dem Upgrade.

Das Flussdiagramm zeigt die geplanten und laufenden Aufgaben am Tagesende über den seit Beginn des gewählten Zeitraums aufsummierten Abschlüssen. Archivieren oder Wiedereröffnen nimmt einen bereits erfassten Abschluss nicht zurück. Bei Boardwechseln zählt die Blockierungszeit für jedes Board nur während der dortigen Verweildauer. Der Schieberegler zeigt die Zahlen am gewählten Stichtag. Das Streudiagramm stellt die Durchlaufzeiten nach Abschlussdatum dar. P85 bezeichnet die Dauer, innerhalb derer mindestens 85 Prozent der gemessenen Zyklen endeten. Die Restzeitprognose teilt das aktuelle WIP durch den durchschnittlichen Tagesdurchsatz und rundet auf volle Tage auf. Sie setzt gleichbleibenden Durchsatz und keine neue Arbeit voraus. CSV und Excel enthalten die Tageswerte und die einzelnen Messungen.

## Quellen

[^1]: [The Kanban Guide, Ausgabe Mai 2025, Abschnitte zu Workflow und Flow Metrics](https://kanbanguides.org/the-kanban-guide/2025.5/)
