# Kanban im Team einsetzen

Diese Anleitung führt vom ersten Board über die tägliche Arbeit bis zu den Kennzahlen. Sie beschreibt auch, was die Anwendung selbst prüft und was euer Team festlegen muss.

> Die Bilder zeigen die englische Oberfläche mit den [Beispieldaten](../prisma/demo/README.md). Im Text stehen die deutschen Bezeichnungen. Die Sprache wechselst du unter **Einstellungen → Sprache**.

[Ein Board einrichten](#ein-board-einrichten) · [Täglich arbeiten](#täglich-arbeiten) · [Aufgaben bearbeiten](#aufgaben-bearbeiten) · [Planen](#planen) · [Automatisieren](#automatisieren) · [Rechte](#zusammenarbeit-und-rechte) · [Archiv und Papierkorb](#archiv-und-papierkorb) · [Boards übertragen](#boards-übertragen) · [Kennzahlen](#kennzahlen-lesen)

| Bereich | Was du dort findest |
|---|---|
| **Übersicht** | Deine offenen, fälligen und blockierten Aufgaben und die letzten Aktivitäten |
| **Posteingang** | Benachrichtigungen und anstehende Fristen |
| **Suche** | Treffer in Boards, Aufgaben, Kommentaren und Labels |
| **Boards** | Alle Boards, auf die du Zugriff hast |
| **Aufgaben** | Liste aller Aufgaben, Backlog, Aufgabenvorlagen, Archiv und Papierkorb |
| **Planung** | Kalender und Zeitachse |
| **Auswertungen** | Kennzahlen und Diagramme |
| **Automatisierung** | Regeln für die Boards, die du verwaltest |
| **Integrationen** | API-Tokens, Kalenderabonnement und ausgehende Verbindungen |
| **Verwaltung**, **Benutzer** | Teams, Einladungen, Protokoll und Konten, nur für Administratoren |
| **Einstellungen** | Sprache, Passwort und Anmeldung über Google oder Microsoft |

## Ein Board einrichten

Administratoren legen Boards unter **Boards → Neues Board** an. Zur Wahl stehen der Standardablauf mit drei Spalten und die gespeicherten Vorlagen. Ein neues Board ist für alle Konten sichtbar. Mit dem Haken bei **Eingeschränktes Board** sehen es zunächst nur Administratoren.

<p align="center">
  <img src="assets/board.png" width="720" alt="Ein Board mit sieben Spalten, einem erreichten WIP-Limit, einer blockierten Karte und dem Alter der laufenden Karten">
</p>

### Spalten und Phasen

Jede Spalte gehört zu einer Arbeitsphase: **Zu erledigen**, **In Bearbeitung** oder **Erledigt**. Die Phase bestimmt den Status der Karten, die Limits und die Kennzahlen. Den Namen der Spalte wählt ihr frei, und mehrere Spalten können dieselbe Phase haben.

Unter **Spalte bearbeiten** legst du außerdem fest:

| Einstellung | Wirkung |
|---|---|
| **WIP-Limit** | Höchstzahl der Karten in dieser Spalte |
| **Zeit hier als Wartezeit zählen** | Die Auswertung weist die Zeit in dieser Spalte getrennt aus. Das passt für Spalten wie „Wartet auf Freigabe“ |
| **Eingangskriterien**, **Ausgangskriterien** | Texte, die das Board anzeigt. Das Team achtet selbst auf ihre Einhaltung |
| Zulässige Quellspalten | Karten kommen nur aus den ausgewählten Spalten. Ohne Auswahl ist jeder Weg erlaubt |
| Prüfung der Voraussetzungen | Eine Karte darf erst hinein, wenn Blockierungen, Checkliste, Unteraufgaben und Abhängigkeiten erledigt sind |

Bis auf das Limit stehen diese Einstellungen auf dem Board oben in der Spalte unter **Spaltenregeln**. In Spalten mit zulässigen Quellen oder mit der Prüfung lassen sich keine neuen Karten anlegen.

<p align="center">
  <img src="assets/workflow.png" width="340" alt="Workflow-Einstellungen mit Board-Limit, einer Kapazitätsgruppe für zwei Spalten, Abschlusskriterien und erwarteter Durchlaufzeit">
  <img src="assets/column.png" width="340" alt="Einstellungen einer Spalte mit Arbeitsphase, WIP-Limit, Wartezeit, Prüfung der Voraussetzungen, Kriterien und zulässigen Quellspalten">
</p>

### Limits

WIP steht für Work in Progress, also für die Arbeit, die gerade läuft. Es gibt drei Arten von Limits:

| Limit | Gilt für | Einstellen unter |
|---|---|---|
| Board | Alle Spalten der Phase „In Bearbeitung“ zusammen | **Board-Optionen → Workflow-Einstellungen** |
| Kapazitätsgruppe | Mehrere Spalten zusammen, zum Beispiel höchstens fünf Karten in Entwicklung und Review | **Board-Optionen → Workflow-Einstellungen → Kapazitätsgruppen** |
| Spalte | Eine einzelne Spalte | **Spalte bearbeiten** |

Ist ein Limit erreicht, erscheint ein Hinweis. Mit **Limit durchsetzen** nimmt das Board keine weitere Karte an. Das gilt beim Ziehen und Verschieben ebenso wie für neue, wiederhergestellte und wiederkehrende Aufgaben und für die REST-API. Blockierte Karten zählen mit, archivierte und gelöschte nicht. Innerhalb einer Kapazitätsgruppe können Karten auch dann wechseln, wenn die Gruppe voll ist.

### Abschlusskriterien und erwartete Durchlaufzeit

In den Workflow-Einstellungen beschreibt ihr unter **Abschlusskriterien**, wann eine Karte fertig ist. Der Text lässt sich über den Spalten aufklappen.

Unter **Erwartete Tage** und **Wahrscheinlichkeit (%)** haltet ihr fest, wie lange eine Karte üblicherweise dauert, zum Beispiel zehn Tage bei 85 Prozent der Karten. Laufende Karten zeigen ihr Alter. Die Zahl wird nach 80 Prozent der erwarteten Zeit orange und nach Ablauf der Zeit rot.

### Spalten ändern und löschen

Wechselt eine Spalte die Phase, ändert sich der Status aller aktiven Karten darin. Eine Spalte lässt sich erst löschen, wenn sie keine Karten mehr enthält, auch nicht im Archiv oder im Papierkorb. Entferne sie außerdem aus Regeln, Kapazitätsgruppen und zulässigen Quellen.

## Täglich arbeiten

### Übersicht und Posteingang

Die **Übersicht** zählt deine offenen, heute fälligen, überfälligen und blockierten Aufgaben. Ein Klick auf eine Zahl öffnet die passende Liste. Darunter stehen die nächsten Fristen und die letzten Änderungen auf deinen Boards.

<p align="center">
  <img src="assets/dashboard.png" width="720" alt="Die Übersicht mit vier Zahlen, den nächsten Aufgaben nach Fälligkeit und den letzten Aktivitäten">
</p>

Der **Posteingang** meldet Änderungen an Aufgaben, für die du zuständig bist oder die du beobachtest, und Kommentare, in denen du erwähnt wirst. Rechts stehen alle Aufgaben, die in den nächsten zwei Tagen fällig oder schon überfällig sind.

### Auf dem Board

- **Verschieben.** Ziehe Karten am Griff mit den sechs Punkten. Das geht mit Maus, Touch und Tastatur. Im Menü einer Karte wählst du mit **In Spalte verschieben** auch ein anderes Board.
- **Öffnen.** Ein Klick auf den Titel öffnet die Aufgabe auf einer eigenen Seite. Das Symbol oben rechts auf der Karte öffnet sie in einer Schnellansicht neben dem Board.
- **Filtern.** Unter **Filter** grenzt du nach Zuständigkeit, Priorität, Label, Fälligkeit und Blockierung ein. **Kompakte Karten** blendet die Beschreibungen aus. Für die Limits zählt weiterhin die ganze Spalte.
- **Ansicht speichern.** Das Lesezeichen speichert Suchtext, Filter, Swimlanes und Darstellung unter einem Namen. Mit **Für dieses Board freigeben** steht die Ansicht allen auf dem Board zur Verfügung.
- **Favoriten.** Der Stern rückt ein Board in der Seitenleiste nach oben.

Swimlanes teilen das Board in Zeilen nach Zuständigkeit, Priorität, Label oder Projekt. Eine Karte mit mehreren Personen oder Labels steht in mehreren Zeilen. Ziehen ist in dieser Ansicht nicht möglich. Nutze stattdessen **In Spalte verschieben**.

<p align="center">
  <img src="assets/swimlanes.png" width="720" alt="Ein Board mit Swimlanes nach Projekt">
</p>

Änderungen anderer Personen erscheinen nach wenigen Sekunden von selbst.

### In der Aufgabenliste

**Aufgaben** zeigt die Aufgaben aller Boards mit Filtern und Sortierung. Die Filter stehen in der Adresse, du kannst sie also als Lesezeichen im Browser ablegen oder weitergeben. Klicke auf eine Priorität, um sie direkt zu ändern.

<p align="center">
  <img src="assets/tasks.png" width="720" alt="Die Aufgabenliste mit Filtern und drei ausgewählten Aufgaben">
</p>

Mit den Kontrollkästchen bearbeitest du mehrere Aufgaben zusammen: **Mir zuweisen**, **Priorität festlegen** oder **Auswahl archivieren**. Das Kästchen in der Kopfzeile wählt die ganze Seite aus. Hat jemand eine der Aufgaben inzwischen geändert, bleibt die gesamte Auswahl unverändert.

### Tastatur

| Taste | Wirkung |
|---|---|
| <kbd>Strg</kbd>+<kbd>K</kbd> oder <kbd>⌘</kbd>+<kbd>K</kbd> | Öffnet die Suche |
| <kbd>/</kbd> | Springt auf einem Board in das Suchfeld |
| <kbd>N</kbd> | Öffnet auf einem Board das Formular für eine neue Aufgabe in der ersten verfügbaren Spalte |
| <kbd>Leertaste</kbd> oder <kbd>Eingabe</kbd> auf einem Griff | Nimmt eine Karte oder Spalte auf und legt sie wieder ab |
| <kbd>←</kbd> <kbd>↑</kbd> <kbd>↓</kbd> <kbd>→</kbd> | Bewegen die aufgenommene Karte oder Spalte |
| <kbd>Esc</kbd> | Bricht das Ziehen ab |

## Aufgaben bearbeiten

Jede Aufgabe hat eine KAN-Nummer, die sich nie ändert. Du findest die Aufgabe damit auch über die Suche.

<p align="center">
  <img src="assets/task.png" width="720" alt="Eine blockierte Aufgabe mit Grund, Checkliste, Abhängigkeiten, Labels und Zuständigen">
</p>

- **Beschreibung und Kommentare** unterstützen Markdown mit Vorschau. Bilder lädst du als Anhang hoch. Von Bildern aus fremden Adressen zeigt die Anwendung nur den Alternativtext.
- **Zuständigkeit.** Neben der zuständigen Person kannst du weitere eintragen. Sie finden die Aufgabe ebenfalls in ihrer Übersicht. Mit **Aufgabe beobachten** erhältst du Benachrichtigungen, ohne zuständig zu sein.
- **Erwähnen.** Tippe in einem Kommentar `@` und den Anfang eines Benutzernamens. Vorgeschlagen werden nur Personen, die die Aufgabe sehen können.
- **Blockieren.** **Aufgabe blockieren** im Menü verlangt einen Grund. Die Karte bleibt in ihrer Spalte und zählt weiter zum Limit. Die Dauer erscheint in der Auswertung.
- **Checkliste.** Die Karte auf dem Board zeigt, wie viele Punkte erledigt sind.
- **Unteraufgaben und Abhängigkeiten.** Lege eine Unteraufgabe an oder suche eine vorhandene Aufgabe nach Titel oder KAN-Nummer. **Übergeordnete Aufgabe** ordnet die aktuelle Aufgabe einer anderen unter, **Abhängig von** nennt eine Voraussetzung. Verknüpfungen gelten nur innerhalb eines Boards. Eine Aufgabe hat höchstens eine übergeordnete Aufgabe und kann auch über Umwege nicht von sich selbst abhängen.
- **Zeiterfassung.** Trage Minuten und eine Notiz ein. Darunter steht die automatisch gemessene Verweildauer in jeder Phase.
- **Anhänge** dürfen je Datei bis zu 2 MiB groß sein.
- **Projekt, Schätzung und eigene Felder** stehen unter **Planung, Wiederholung und eigene Felder**.
- **Verlauf.** Hier siehst du, wer was wann geändert hat.

Ändern zwei Personen gleichzeitig dieselbe Aufgabe, wird die spätere Änderung nicht gespeichert. Der Editor behält deinen Text. Kopiere ihn, schließe den Editor und öffne die Aufgabe erneut.

### Vorlagen und Kopien

**Aufgabe duplizieren** im Menü legt eine Kopie an. Sie übernimmt Beschreibung, Priorität, zuständige Person, Termine, Labels, Projekt, Schätzung, eigene Felder und die Checkliste mit lauter offenen Punkten. Kommentare, Anhänge, Zeiteinträge und weitere Zuständige bleiben beim Original.

Für wiederkehrende Arten von Arbeit setzt du bei einer Aufgabe den Haken **Als Aufgabenvorlage verwenden**. Sie erscheint dann unter **Aufgaben → Aufgabenvorlagen**, wo du sie bei Bedarf duplizierst.

### Wiederkehrende Aufgaben

Trage unter **Planung, Wiederholung und eigene Felder** den Abstand in Tagen und den nächsten Termin ein. Am Termin legt die tägliche Wartung eine Kopie an, die an diesem Tag fällig ist. Die Kopie kommt in die erste Spalte der Phase „Zu erledigen“.

## Planen

**Aufgaben → Backlog** sammelt offene Aufgaben ohne Board. Mit den Pfeilen bringst du sie in eine Reihenfolge. Wählst du in der Zeile ein Board aus, kommt die Aufgabe in dessen erste Spalte.

**Planung → Kalender** zeigt Fälligkeiten in Grün. Pfeile kennzeichnen geplante Starts und den nächsten Termin wiederkehrender Aufgaben.

**Planung → Zeitachse** zeichnet einen Balken vom geplanten Start bis zur Fälligkeit. Er ist orange, solange eine Abhängigkeit offen ist. Die Voraussetzungen stehen unter dem Titel.

<p align="center">
  <img src="assets/planning.png" width="720" alt="Die Zeitachse eines Monats mit Balken vom geplanten Start bis zur Fälligkeit, orange bei offenen Abhängigkeiten">
</p>

Die Schaltfläche **iCal** lädt die Termine herunter. Ein Abonnement, das sich selbst aktualisiert, erzeugst du unter **Integrationen → Meine Aufgaben abonnieren**.

## Automatisieren

Wer ein Board verwaltet, legt unter **Automatisierung** Regeln an. Eine Regel reagiert, wenn eine Aufgabe erstellt, verschoben, abgeschlossen oder blockiert wird. Sie kann dann die Priorität festlegen, ein Label hinzufügen, die Aufgabe einer Person zuweisen oder eine Fälligkeit in einigen Tagen setzen.

Auf Wunsch gilt eine Regel nur für eine Spalte oder eine Priorität. Die Regel im Bild setzt für neue Aufgaben mit hoher Priorität in der Spalte „Eingang“ eine Frist von drei Tagen.

<p align="center">
  <img src="assets/automation.png" width="720" alt="Die Seite Automatisierung mit dem Formular für eine Regel und einer aktiven Regel">
</p>

- Eine Regel löst keine weitere Regel aus.
- Kommt eine Karte in eine Spalte der Phase „Erledigt“, gilt **Aufgabe abgeschlossen** und nicht **Aufgabe verschoben**.
- Eine Regel, die gewirkt hat, steht im Verlauf der Aufgabe.
- Mit **Pausieren** schaltest du eine Regel aus, ohne sie zu löschen.

Erledigte Karten archiviert die Anwendung auf Wunsch von selbst. Trage dazu in den Workflow-Einstellungen die Zahl der Tage ein. Aufgabenvorlagen und wiederkehrende Aufgaben bleiben stehen. Das Archivieren, die Wiederholungen und die Erinnerungen erledigt eine [tägliche Wartung](integrations.md#wartung), die der Betreiber einmal einrichtet.

## Zusammenarbeit und Rechte

| Rolle | Rechte |
|---|---|
| Administrator | Alles, auf jedem Board. Dazu Konten, Teams, Einladungen, Vorlagen und ausgehende Verbindungen |
| **Board-Administrator** | Name, Spalten, Limits und Regeln eines Boards. Kann Bearbeiter und Betrachter eintragen |
| **Bearbeiter** | Aufgaben anlegen, ändern, verschieben, kommentieren und archivieren |
| **Betrachter** | Lesen, Aufgaben beobachten, Favoriten und eigene Ansichten anlegen |

Ein Teamboard sehen alle Konten. Benutzer können es bearbeiten, sofern sie dort nicht als Betrachter eingetragen sind. Ein eingeschränktes Board sehen nur Administratoren, eingetragene Personen und freigegebene Teams. Die direkte Rolle einer Person geht der Freigabe ihres Teams vor. Ein Konto mit der Rolle Betrachter kann auf keinem Board etwas ändern. Rollen vergibst du unter **Board-Optionen → Board-Zugriff**, Teams und Einladungen stehen unter **Verwaltung**.

- Verliert jemand den Zugriff, entfernt die Anwendung auch die Zuweisungen und Beobachtungen auf diesem Board.
- Wechselt eine Aufgabe das Board, können alle mit Zugriff auf das neue Board auch Kommentare, Dateien und Verlauf lesen. Verknüpfungen mit anderen Aufgaben entfallen.
- Aus einem eingeschränkten Board können nur Administratoren Aufgaben herausnehmen.
- Ein Einladungslink gilt sieben Tage und für eine Person. Wer ihn hat, kann ihn verwenden. Gib ihn deshalb nur an die vorgesehene Person weiter. Wer schon ein Konto hat, meldet sich zuerst an und öffnet dann den Link.

Alle Einzelheiten stehen im englischen Dokument [Board access](collaboration.md#board-access).

## Archiv und Papierkorb

Ins Archiv gehören erledigte Aufgaben, die auffindbar bleiben sollen. Im Papierkorb landen Aufgaben, die niemand mehr braucht. Beide findest du unter **Aufgaben**.

Archivierte und gelöschte Aufgaben sind schreibgeschützt und belegen keinen Platz in Limits. **Wiederherstellen** hängt sie an das Ende ihrer Spalte, sofern durchgesetzte Limits und die Prüfung der Voraussetzungen es erlauben. Endgültig löschen können nur Administratoren. Dabei verschwinden auch Anhänge, Kommentare, Zeiteinträge und der Verlauf.

## Boards übertragen

Administratoren finden die Funktionen dafür unter **Boards → Vorlagen und Transfer**.

- **Vorlage speichern** übernimmt Spalten, Regeln für Übergänge und Workflow-Einstellungen ohne Karten. Die Vorlage steht danach beim Anlegen eines Boards zur Wahl.
- **JSON exportieren** sichert ein ganzes Board mit Archiv, Papierkorb, Anhängen, Kommentaren, Zeiteinträgen, Verlauf, Regeln und direkten Mitgliedern. Behandle die Datei vertraulich.

Der Import legt immer ein neues, eingeschränktes Board mit neuen KAN-Nummern an. Die Datei darf bis zu 32 MiB groß sein und 5.000 Aufgaben enthalten. Manche Hoster lassen nur kleinere Dateien zu. Zwei Optionen sind zunächst ausgeschaltet:

| Option | Mit Haken | Ohne Haken |
|---|---|---|
| **Zugriff für gleichnamige Mitglieder und Zuständige freigeben** | Personen werden über den Benutzernamen zugeordnet. Board-Administratoren werden zu Bearbeitern, reine Zuständige zu Betrachtern. Prüfe vorher, ob gleiche Namen dieselben Personen meinen | Das Board hat keine Mitglieder. Nur Zuweisungen an Administratoren bleiben erhalten |
| **Regeln, Wiederholungen und automatische Archivierung übernehmen** | Zeitpläne und aktive Regeln laufen weiter | Regeln sind pausiert, Zeitpläne entfallen |

Unbekannte Konten legt der Import nicht an, und eine Regel für eine unbekannte Person lässt er aus. Freigaben für Teams, persönliche Ansichten, Beobachtungen und ausgehende Verbindungen sind nicht in der Datei enthalten. Zum Sichern der ganzen Installation brauchst du eine Kopie der Datenbank.

## Kennzahlen lesen

**Auswertungen** zeigt Kennzahlen für ein Board oder für alle Boards, wahlweise über 7, 14, 30, 90 oder 180 Tage. Ein Tag beginnt um Mitternacht UTC. Die ersten vier Kennzahlen entsprechen dem Kanban Guide.[^1]

<p align="center">
  <img src="assets/analytics.png" width="720" alt="Auswertungen in der dunklen Darstellung mit Kennzahlen, kumulativem Flussdiagramm, Streudiagramm der Durchlaufzeiten und der Zeit je Phase">
</p>

| Kennzahl | Bedeutung |
|---|---|
| Work in Progress (WIP) | Begonnene und noch offene Aufgaben zum jetzigen Zeitpunkt |
| Durchsatz | Zahl der Abschlüsse im gewählten Zeitraum |
| Aufgabenalter | Zeit seit dem Beginn einer laufenden Aufgabe |
| Durchlaufzeit | Zeit vom Beginn der Arbeit bis zum Abschluss |
| Lieferzeit | Zeit vom Anlegen der Aufgabe bis zum Abschluss |
| Wartezeit | Zeit in Spalten, die als Wartezeit zählen |
| Blockierte Zeit | Zeit, in der Aufgaben blockiert waren, nach Grund |

Alter, Durchlaufzeit und Lieferzeit gibt die Seite als Median an. Die eine Hälfte der Aufgaben liegt darunter, die andere darüber.

### So wird gemessen

- Die Uhr startet, wenn eine Aufgabe zum ersten Mal in die Phase „In Bearbeitung“ kommt. Ein Wechsel zwischen Spalten dieser Phase setzt sie nicht zurück.
- Geht eine Aufgabe zurück in die Phase „Zu erledigen“, endet dieser Versuch ohne Durchlaufzeit.
- Wird eine erledigte Aufgabe wieder geöffnet und erneut abgeschlossen, zählt sie zweimal zum Durchsatz.
- Aufgaben, die ohne Beginn abgeschlossen werden, zählen zum Durchsatz. Ihre Durchlaufzeit bleibt unbekannt.
- Für Daten aus einer älteren Version beginnt die Messung frühestens mit dem Update.

### Diagramme

- **Kumulativer Fluss.** Die Flächen zeigen für jeden Tag die geplanten und laufenden Aufgaben über der Summe der Abschlüsse. Wird die Fläche „In Bearbeitung“ höher, beginnt das Team mehr, als es abschließt. Mit dem Schieberegler liest du die Zahlen eines Tages ab.
- **Durchlaufzeit nach Abschlussdatum.** Jeder Punkt ist eine abgeschlossene Aufgabe. P85 ist die Dauer, in der mindestens 85 Prozent der Aufgaben fertig wurden. P50 und P95 sind entsprechend zu lesen.
- **Zeit je Phase** und **Häufige Blockierungen** zeigen, wo Aufgaben liegen bleiben.

Die **Restzeit für laufende Arbeit** teilt das aktuelle WIP durch den durchschnittlichen Durchsatz pro Tag. Sie ist nur eine grobe Schätzung und setzt voraus, dass der Durchsatz gleich bleibt und keine neue Arbeit hinzukommt.

**CSV** und **XLSX** enthalten die Tageswerte und die einzelnen Messungen für eigene Auswertungen.

[^1]: [The Kanban Guide, Ausgabe Mai 2025, Abschnitte zu Workflow und Flow Metrics](https://kanbanguides.org/the-kanban-guide/2025.5/)
