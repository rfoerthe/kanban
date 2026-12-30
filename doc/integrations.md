# Betrieb, Anmeldung und Schnittstellen

Diese Anleitung richtet sich an alle, die Kanban betreiben oder mit anderen Systemen verbinden. Alle Dienste auf dieser Seite sind freiwillig. Ohne sie funktionieren Boards, Anmeldung und Auswertungen genauso, nur wiederkehrende Aufgaben, Erinnerungen und das automatische Archivieren brauchen die [Wartung](#wartung).

- Installation, Updates und alle Umgebungsvariablen stehen in der [Setup-Anleitung](setup.md) (englisch).
- Fehlermeldungen und ihre Ursachen stehen unter [Troubleshooting](troubleshooting.md) (englisch).

## Wartung

Ein Aufruf von `/api/maintenance` erledigt am Tag, was keine Person auslöst:

- Er legt fällige wiederkehrende Aufgaben an.
- Er archiviert erledigte Karten auf Boards, für die eine Frist eingestellt ist.
- Er legt Erinnerungen in den Posteingang.
- Er sendet ausstehende Ereignisse, wenn der [Versand](#ausgehende-ereignisse) eingeschaltet ist.

### Einrichten

Setze `CRON_SECRET` auf einen langen zufälligen Wert. Vercel ruft die Route dann täglich um 05:00 UTC auf und sendet den Wert als Bearer-Token mit.[^1] Der Zeitplan steht in der [vercel.json](../vercel.json). Auf einem eigenen Server übernimmt das zum Beispiel cron. Einen passenden Aufruf zeigt die [Setup-Anleitung](setup.md#your-own-server). Die Route nimmt GET und POST an.

Die Antwort zählt, was geschehen ist:

```json
{
  "maintenance": { "created": 2, "archived": 5, "reminded": 3, "failed": 0 },
  "outbound": { "sent": 4, "failed": 0 }
}
```

`outbound` ist `null`, solange der Versand ausgeschaltet ist. Ohne `CRON_SECRET` antwortet die Route mit HTTP 503, bei einem falschen Token mit HTTP 401. Administratoren können die Wartung auch von Hand unter **Automatisierung → Wartung starten** ausführen.

### Verhalten

- **Wiederkehrende Aufgaben.** Die Kopie kommt in die erste Spalte der Phase „Zu erledigen“. Fehlt eine solche Spalte oder ist ein durchgesetztes Limit erreicht, bleibt der Termin fällig und zählt als `failed`. Der nächste Lauf versucht es erneut.
- **Nach einer Pause.** Hat die Wartung mehrere Termine verpasst, entsteht eine Kopie für den ältesten davon. Danach gilt der nächste Termin in der Zukunft.
- **Archivieren.** Aufgabenvorlagen und wiederkehrende Aufgaben bleiben stehen.
- **Erinnerungen.** Jede Person erhält je Aufgabe und Termin höchstens drei: in den zwei Tagen davor, am Tag selbst und danach.
- **Menge.** Ein Lauf bearbeitet bis zu 100 wiederkehrende Aufgaben und archiviert bis zu 100 Karten je Board. Der Rest folgt beim nächsten Lauf.

## Einladungen und Anmeldung

Setze für E-Mails und Single Sign-on zuerst `KANBAN_ORIGIN` auf die öffentliche HTTPS-Adresse, zum Beispiel `https://kanban.example.org`. Zum Testen geht auch HTTP mit localhost oder 127.0.0.1.

### Einladungen per E-Mail

Der Versand läuft über Resend.[^2] Er braucht `RESEND_API_KEY` und in `KANBAN_MAIL_FROM` einen Absender, den Resend für dein Konto akzeptiert. Ohne diese Werte zeigt die Verwaltung den Einladungslink zum Kopieren an. Kanban verschickt keine weiteren E-Mails.

### Single Sign-on

1. Registriere beim Anbieter eine vertrauliche Webanwendung.
2. Trage als Rücksprungadresse `https://kanban.example.org/api/oidc/callback` mit deinem eigenen Host ein.
3. Setze die Variablen und starte die Anwendung neu.
4. Melde dich mit deinem Passwort an und verbinde das Konto unter **Einstellungen → Single Sign-on**.

| Anbieter | Variablen |
|---|---|
| Google[^3] | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` |
| Microsoft Entra ID[^4] | `ENTRA_TENANT_ID` (die GUID des Mandanten), `ENTRA_CLIENT_ID`, `ENTRA_CLIENT_SECRET` |

Jede Person verbindet ihr Konto selbst. Kanban ordnet niemanden anhand der E-Mail-Adresse zu und legt keine Konten an. Ein Anbieter, dem ein Wert fehlt, erscheint nicht auf der Anmeldeseite. Wie die Anmeldung geschützt ist, beschreibt [Authentication](authentication.md#single-sign-on) (englisch).

## REST-API

Persönliche Tokens erstellst du unter **Integrationen**. Ein Token gilt 1 bis 365 Tage und hat die aktuellen Rechte deines Kontos. Schreiben darf es nur mit dem Haken bei **Aufgabenänderungen erlauben**. Speichere es sofort, denn die Seite zeigt es nur einmal. Wenn du dein Passwort änderst oder ein Administrator es zurücksetzt, verfallen alle deine Tokens.

<p align="center">
  <img src="assets/integrations.png" width="720" alt="Die Seite Integrationen mit API-Tokens, Kalender und ausgehenden Verbindungen">
</p>

Sende das Token im Header `Authorization`. In diesem Beispiel stehen Token und Adresse in Umgebungsvariablen:

```sh
curl --fail --silent --show-error \
  --header "Authorization: Bearer $KANBAN_API_TOKEN" \
  "$KANBAN_ORIGIN/api/v1/boards"
```

Alle Pfade beginnen mit `/api/v1`. `{id}` ist die ID aus dem JSON, nicht die KAN-Nummer.

| Methode und Pfad | Inhalt |
|---|---|
| GET `/boards` | Sichtbare Boards |
| GET `/boards/{id}` | Ein Board mit Spalten und aktiven Karten |
| GET `/tasks?board={id}&q=Suchwort&page=1` | Aktive Aufgaben, 50 pro Seite. Board und Suchwort im Titel sind optional. `next` enthält die nächste Seite oder `null` |
| GET `/tasks/{id}` | Eine Aufgabe mit Kommentaren und Verlauf |
| POST `/tasks` | Neue Aufgabe: `{"title":"Freigabe","columnId":"spalten-id","priority":"HIGH"}`. Ohne `columnId` kommt sie in das Backlog |
| PATCH `/tasks/{id}` | Felder ändern: `{"version":1,"patch":{"title":"Freigabe prüfen","dueDate":"2027-01-31"}}` |
| POST `/tasks/{id}/move` | Auf demselben Board verschieben: `{"version":2,"columnId":"ziel-id","position":0}` |
| POST `/tasks/{id}/assign` | Auf ein anderes Board setzen: `{"version":3,"boardId":"board-id","targetColumnId":"spalten-id"}`. Ohne `targetColumnId` gilt die erste Spalte |
| POST `/tasks/{id}/comments` | Kommentieren: `{"body":"Freigabe liegt vor."}` |
| POST `/tasks/{id}/archive` | Archivieren: `{"version":4}` |
| POST `/tasks/{id}/restore` | Wiederherstellen: `{"version":5}` |
| DELETE `/tasks/{id}` | In den Papierkorb legen: `{"version":6}` |

Beim Anlegen und Ändern sind außerdem `description` und `assigneeId` möglich. Jede Änderung erhöht die Version der Aufgabe, nur ein Kommentar nicht. Verwende für die nächste Änderung die Version aus der letzten Antwort. Der Anfragekörper darf bis zu 64 KiB groß sein.

| Status | Bedeutung |
|---|---|
| 400 | Der Inhalt der Anfrage ist ungültig |
| 401 | Das Token fehlt, ist falsch oder abgelaufen |
| 403 | Das Token oder das Konto darf nur lesen |
| 404 | Nicht vorhanden, nicht sichtbar oder auf diesem Board nur lesbar. Eine zu große Anfrage endet ebenfalls so |
| 409 | Die Version ist veraltet, oder ein Limit oder eine Regel verhindert die Änderung. Lies die Aufgabe neu |

## Ausgehende Ereignisse

Kanban kann andere Systeme über Änderungen informieren. Titel, Nummern und Links der Aufgaben verlassen dabei die Anwendung, auch bei eingeschränkten Boards. Kläre vorher, ob das für das jeweilige Board zulässig ist.

1. Trage Adresse und Zugangsdaten des Ziels in die Konfiguration des Servers ein. In der Oberfläche lassen sie sich weder sehen noch ändern.
2. Setze `KANBAN_DELIVERIES=enabled` und starte die Anwendung neu.
3. Wähle als Administrator unter **Integrationen → Ausgehende Verbindungen** ein Board und verbinde das Ziel.

| Ziel | Konfiguration | Was ankommt |
|---|---|---|
| Webhook | `KANBAN_WEBHOOK_URL` mit HTTPS und `KANBAN_WEBHOOK_SECRET` | Jede Änderung an einer Aufgabe als signiertes JSON |
| Slack[^5] | `KANBAN_SLACK_URL`, ein Incoming Webhook | Jede Änderung an einer Aufgabe als Nachricht |
| Microsoft Teams[^6] | `KANBAN_TEAMS_URL`, ein Webhook für Adaptive Cards | Jede Änderung an einer Aufgabe als Nachricht |
| GitHub[^7] | `KANBAN_GITHUB_REPO` als `organisation/repository` und `KANBAN_GITHUB_TOKEN` | Ein Issue für jede neue Karte |
| GitLab.com[^8] | `KANBAN_GITLAB_PROJECT` als ID oder Pfad und `KANBAN_GITLAB_TOKEN` | Ein Issue für jede neue Karte |

Die Verbindungen arbeiten nur in eine Richtung. Wird ein Issue geschlossen, ändert sich die Karte nicht. Links enthalten die Nachrichten nur, wenn `KANBAN_ORIGIN` gesetzt ist.

### Webhook prüfen

Der Webhook sendet dieses Format:

```json
{
  "id": "zustell-id",
  "event": "MOVED",
  "boardId": "board-id",
  "task": {
    "id": "aufgaben-id",
    "title": "Freigabe prüfen",
    "status": "OPEN",
    "number": 42,
    "url": "https://kanban.example.org/tasks/aufgaben-id"
  }
}
```

`event` nennt die Art der Änderung. Alle Werte stehen unter `TaskEventType` in der [schema.prisma](../prisma/schema.prisma). Ändert jemand mehrere Felder auf einmal, kommt nur ein Ereignis mit einer dieser Änderungen an. `task` zeigt den Stand beim Versand, nicht den bei der Änderung.

Der Header `X-Kanban-Signature` enthält `sha256=` und danach den HMAC-SHA256 des unveränderten Anfragekörpers mit deinem Schlüssel, in hexadezimaler Schreibweise. Vergleiche ihn, bevor du die Daten verarbeitest. `X-Kanban-Delivery` wiederholt die Zustell-ID. Merke sie dir, um doppelte Zustellungen zu erkennen.

### Zustellung und Wiederholung

Ein Ereignis wird zusammen mit der Änderung gespeichert und geht daher nicht verloren. Nach jeder Änderung an einer Aufgabe sendet die Anwendung bis zu fünf wartende Ereignisse, bei der Wartung bis zu zehn.

Schlägt ein Versuch fehl, wartet das Ereignis mindestens 2 Minuten, danach 4, 8, 16 und 32 Minuten. Nach sechs Versuchen gibt die Anwendung auf. Antwortet das Ziel nicht innerhalb von sechs Sekunden, zählt das ebenfalls als Fehler. Das Ereignis kann dort dann doppelt ankommen.

Wenn du eine Verbindung trennst oder eine Aufgabe auf ein anderes Board verschiebst, entfallen die wartenden Ereignisse.

## Export und Kalender

| Weg | Inhalt |
|---|---|
| **Auswertungen → CSV** oder **XLSX** | Tageswerte und einzelne Messungen für das gewählte Board und den gewählten Zeitraum |
| **Planung → iCal** | Fälligkeiten aller offenen Aufgaben, die du sehen kannst, zum einmaligen Import |
| **Integrationen → Meine Aufgaben abonnieren** | Eine private Adresse, die dein Kalenderprogramm regelmäßig abruft |

Das Abonnement gilt 90 Tage und enthält nur Titel und Fälligkeiten der offenen Aufgaben, für die du zuständig bist. Wer die Adresse kennt, kann sie lesen. Behandle sie wie ein Passwort und widerrufe sie auf derselben Seite, wenn sie in falsche Hände geraten ist. Zugriff auf die REST-API gibt sie nicht.

Angemeldete Personen können die Dateien auch direkt über `/api/export/csv`, `/api/export/xlsx` und `/api/export/ics` abrufen. `board` und bei Auswertungen `days` grenzen den Inhalt ein.

## Vor dem ersten Einsatz

Die automatischen Tests des Projekts arbeiten mit nachgestellten Antworten von Anbietern. Probiere eine neue Verbindung deshalb zuerst mit einem eigenen Testboard aus, das keine vertraulichen Aufgaben enthält.

[^1]: [Vercel – Managing Cron Jobs](https://vercel.com/docs/schedules/cron-jobs/manage-cron-jobs)
[^2]: [Resend – Send email](https://resend.com/docs/api-reference/emails/send-email)
[^3]: [Google – OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect)
[^4]: [Microsoft – OpenID Connect auf der Microsoft-Identitätsplattform](https://learn.microsoft.com/en-us/entra/identity-platform/v2-protocols-oidc)
[^5]: [Slack – Sending messages using incoming webhooks](https://docs.slack.dev/messaging/sending-messages-using-incoming-webhooks/)
[^6]: [Microsoft Teams – Incoming Webhooks](https://learn.microsoft.com/en-us/microsoftteams/platform/webhooks-and-connectors/how-to/add-incoming-webhook)
[^7]: [GitHub – Create an issue](https://docs.github.com/en/rest/issues/issues#create-an-issue)
[^8]: [GitLab – Issues API](https://docs.gitlab.com/api/issues/)
