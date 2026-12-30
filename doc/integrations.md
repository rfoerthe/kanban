# Betrieb, Anmeldung und Schnittstellen

Diese Anleitung beschreibt die optionalen Dienste für die Kanban-Anwendung. Das Board, die lokale Anmeldung und alle internen Funktionen arbeiten ohne Anbieter-Zugangsdaten. Die Namen der Umgebungsvariablen stehen auch in der [Beispielkonfiguration](../.env.example).

## Installation und Upgrade

Nutze Node.js 24 und die [Installationsanleitung](setup.md). Sichere bei bestehenden Installationen zuerst die Datenbank. Die neuen Migrationen ergänzen das Datenmodell, übernehmen die bisherigen Rollen und vergeben Kartenkennungen. `npm run db:seed` ist nur für neue lokale Datenbanken bestimmt. Für Testsysteme gibt es [Beispieldaten](../prisma/demo/README.md), die sich wieder entfernen lassen.

```sh
npm ci
npx prisma generate
npm run db:migrate
npm run build
npm start
```

Der vorhandene Vercel-Produktionsbuild wendet ausstehende Migrationen nach dem Build an. Lokal und in einer selbst betriebenen Umgebung führt der Betreiber die Migration aus. Hinter einem Reverse Proxy müssen die externen Host- und HTTPS-Angaben stimmen. Deaktiviere die Antwortpufferung für `/api/live`. Stelle bei Upgrades sicher, dass alle schreibenden Instanzen zeitnah die neue Version verwenden, damit die Historie der Arbeitsphasen vollständig bleibt.

## Wartung

Die Projektkonfiguration in [vercel.json](../vercel.json) sieht für die Produktion einen täglichen Aufruf von `/api/maintenance` um 05:00 UTC vor. Setze vor dem Deployment `CRON_SECRET` auf einen langen zufälligen Wert. Vercel übermittelt ihn als Bearer-Token.[^1] Ohne diesen Wert antwortet der Endpunkt mit HTTP 503. Ein falsches Token führt zu HTTP 401. Für selbst gehostete Installationen kann ein eigener Zeitgeber die gleiche Route per GET oder POST aufrufen. Ein manueller Lauf ist unter **Automatisierung → Wartung starten** für globale Administratoren verfügbar.

Der Lauf verarbeitet pro Aufruf bis zu 100 fällige Serien und bis zu 100 zu archivierende Aufgaben je Board. Bei längeren Ausfällen erzeugt er eine Kopie für den ältesten fälligen Termin und setzt die Serie auf den nächsten zukünftigen Termin. Die neue Aufgabe landet in der ersten Spalte der Phase „Zu erledigen“. Wenn keine solche Spalte verfügbar ist oder ein festes Limit greift, bleibt die Serie fällig. Als Vorlage markierte und weiterhin wiederkehrende Aufgaben werden nicht automatisch archiviert.

Erinnerungen für bald fällige, heute fällige und überfällige Aufgaben werden pro Person, Aufgabe, Termin und Art einmal angelegt. Der Posteingang zeigt zusätzlich eine aktuelle Liste der anstehenden Fristen. Die E-Mail-Konfiguration dient dem Versand von Einladungen.

## Einladungen und Anmeldung

Setze `KANBAN_ORIGIN` auf die externe HTTPS-Adresse, zum Beispiel `https://kanban.example.org`. Für die lokale Entwicklung ist HTTP über localhost oder 127.0.0.1 möglich. Der Versand von Einladungen erfordert zusätzlich `RESEND_API_KEY` und `KANBAN_MAIL_FROM` für einen beim Anbieter zugelassenen Absender.[^2] Ohne Mailkonfiguration kann die Administration weiterhin einen Einladungslink erzeugen und kopieren.

Für OpenID Connect wird pro Anbieter ein vertraulicher Web-Client mit der Rücksprungadresse `https://kanban.example.org/api/oidc/callback` registriert. Ersetze den Beispielhost durch den tatsächlichen Host der Anwendung.

| Anbieter | Serverseitige Variablen |
|---|---|
| Google[^3] | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` |
| Microsoft Entra ID[^4] | `ENTRA_TENANT_ID` als Mandanten-GUID, `ENTRA_CLIENT_ID`, `ENTRA_CLIENT_SECRET` |

Melde dich zuerst mit dem lokalen Konto an. Wähle **Einstellungen → Single Sign-on** und verbinde das gewünschte Konto. Die Zuordnung verwendet den bestätigten Aussteller und die Subject-ID. E-Mail-Adressen führen weder zu einer automatischen Zuordnung noch zur Anlage neuer Benutzer. Die Anwendung nutzt den Authorization Code Flow mit PKCE und prüft State, Nonce, Signatur und die bestehende Sitzung beim Verknüpfen. Anbieter ohne vollständige Konfiguration bleiben ausgeblendet. In den Einstellungen lässt sich die Verknüpfung wieder lösen.

## REST-API

Erstelle unter **Integrationen** ein persönliches Token. Wähle eine Laufzeit von 1 bis 365 Tagen und bei Bedarf Schreibzugriff. Kopiere das Token sofort in einen sicheren Speicher. Das Token wird nach dem Schließen nicht erneut angezeigt. Es übernimmt die aktuellen Rechte des Kontos. Eine Änderung oder ein Zurücksetzen des Passworts widerruft die persönlichen Tokens.

Sende bei jedem Aufruf den HTTP-Header `Authorization: Bearer <Token>`. Für Änderungen wird JSON erwartet. Beispiel mit bereits gesetzten Umgebungsvariablen für einen lesenden Zugriff

```sh
curl --fail --silent --show-error \
  --header "Authorization: Bearer $KANBAN_API_TOKEN" \
  "$KANBAN_ORIGIN/api/v1/boards"
```

Die folgenden Pfade beginnen mit `/api/v1`. Verwende jeweils die interne ID aus dem JSON.

| Methode und Pfad | Inhalt |
|---|---|
| GET `/boards` | Sichtbare Boards |
| GET `/boards/{id}` | Spalten und aktive Karten |
| GET `/tasks?board={id}&q=Suchwort&page=1` | Aktive Aufgaben mit optionalem Board- und Titelfilter, 50 pro Seite. `next` liefert die nächste Seitennummer oder null. |
| GET `/tasks/{id}` | Einzelne Aufgabe mit Verlauf und Kommentaren |
| POST `/tasks` | `{"title":"Freigabe","columnId":"spalten-id","priority":"HIGH"}`. Ohne Spalte entsteht eine Backlog-Aufgabe. |
| PATCH `/tasks/{id}` | `{"version":1,"patch":{"title":"Freigabe prüfen","dueDate":"2027-01-31"}}` |
| POST `/tasks/{id}/move` | `{"version":2,"columnId":"ziel-id","position":0}` für dasselbe Board |
| POST `/tasks/{id}/assign` | `{"version":3,"boardId":"board-id","targetColumnId":"spalten-id"}`. Die Zielspalte ist optional. |
| POST `/tasks/{id}/comments` | `{"body":"Freigabe liegt vor."}` |
| POST `/tasks/{id}/archive` | `{"version":4}` |
| POST `/tasks/{id}/restore` | `{"version":5}` |
| DELETE `/tasks/{id}` | `{"version":6}` verschiebt die Karte in den Papierkorb |

Lies nach jeder Änderung die zurückgegebene Version. Bei einem Konflikt liefert die API HTTP 409. Prüfe dann den aktuellen Stand und die Workflow-Regeln. HTTP 400 weist auf ungültige Daten hin, 401 auf ein fehlendes oder abgelaufenes Token, 403 auf fehlende Schreibrechte und 404 auf eine unbekannte oder unzugängliche Ressource. Der JSON-Anfragekörper ist auf 64 KiB begrenzt.

## Ausgehende Ereignisse

Die Zieladressen und Zugangsdaten werden ausschließlich serverseitig konfiguriert. Wähle danach als globaler Administrator unter **Integrationen** das Board und verbinde das gewünschte Ziel. Setze `KANBAN_DELIVERIES=enabled` erst, wenn die Ziele für die jeweiligen Board-Inhalte freigegeben sind. Ausgehende Verbindungen können Titel, Kennungen und Links auch eingeschränkter Karten an Dritte übertragen.

| Ziel | Konfiguration und Verhalten |
|---|---|
| Webhook | `KANBAN_WEBHOOK_URL` und `KANBAN_WEBHOOK_SECRET` für signierte JSON-Ereignisse über HTTPS |
| Slack[^5] | `KANBAN_SLACK_URL` für einen Incoming Webhook |
| Microsoft Teams[^6] | `KANBAN_TEAMS_URL` für einen Webhook, der Adaptive Cards akzeptiert |
| GitHub[^7] | `KANBAN_GITHUB_REPO` im Format Organisation/Repository und `KANBAN_GITHUB_TOKEN` mit Berechtigung zur Issue-Erstellung |
| GitLab.com[^8] | `KANBAN_GITLAB_PROJECT` als Projekt-ID oder Gruppenpfad und `KANBAN_GITLAB_TOKEN` für die Issue-Erstellung |

GitHub und GitLab legen bei der Erstellung einer neuen Karte ein Issue an. Diese Verbindung arbeitet ausgehend. Externe Statusänderungen werden nicht zurückgeschrieben. Slack und Teams erhalten Hinweise auf Aufgabenereignisse. Beim allgemeinen Webhook enthalten die Felder `id`, `event`, `boardId` und `task` die Zustellkennung, das Ereignis, die Board-ID und die Aufgabendaten. Verifiziere `X-Kanban-Signature` anhand des unveränderten Anfragekörpers mit HMAC-SHA256 und dem konfigurierten Schlüssel. Der Wert beginnt mit `sha256=` und enthält die hexadezimale Signatur. Verwende `X-Kanban-Delivery` zur Deduplizierung.

Die Warteschlange entsteht gemeinsam mit dem Aufgabenereignis. Nach einer Änderung können bis zu fünf Nachrichten verarbeitet werden, im Wartungslauf bis zu zehn. Fehler führen zu einem späteren Versuch mit zunehmendem Abstand. Nach sechs fehlgeschlagenen Versuchen endet die automatische Wiederholung. Bei unbestätigten Antworten können externe Systeme Duplikate erhalten. Das Trennen einer Verbindung entfernt ihre Warteschlange. Beim Verschieben in ein anderes Board werden ausstehende Zustellungen an das alte Board verworfen.

## Datenexport und Prüfung

Die Browser-Sitzung berechtigt zu den sichtbaren Daten in `/api/export/csv`, `/api/export/xlsx` und `/api/export/ics`. Die Parameter `board` und bei Berichten auch `days` begrenzen den Umfang. Der iCal-Download enthält die aktuellen Fälligkeitstermine offener Aufgaben. Für einen späteren Stand ist ein neuer Export erforderlich. Unter **Integrationen → Meine Aufgaben abonnieren** kannst du außerdem eine persönliche, 90 Tage gültige iCal-Adresse erzeugen. Das Abonnement enthält nur die Titel und Fälligkeiten deiner eigenen offenen Aufgaben einschließlich zusätzlicher Zuweisungen. Jeder mit dem Link kann diese Daten lesen. Schütze die Adresse wie ein Passwort, protokolliere sie nicht im Klartext und widerrufe sie bei Bedarf in derselben Ansicht. Diese Adresse gewährt keinen REST-Zugriff.

`npm run check` prüft Typen und Lint-Regeln, führt die isolierten Datenbanktests aus, baut die Produktion und startet die Browser-Tests. Die Tests für die Identitätsanbieter, den E-Mail-Versand und externe Schnittstellen arbeiten mit lokalen Testantworten. Prüfe nach der Einrichtung echte Anbieter zunächst mit einem separaten Testboard und freigegebenen Zielen.

## Quellen

[^1]: [Vercel – Managing Cron Jobs](https://vercel.com/docs/schedules/cron-jobs/manage-cron-jobs)
[^2]: [Resend – Send email](https://resend.com/docs/api-reference/emails/send-email)
[^3]: [Google – OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect)
[^4]: [Microsoft – OpenID Connect auf der Microsoft-Identitätsplattform](https://learn.microsoft.com/en-us/entra/identity-platform/v2-protocols-oidc)
[^5]: [Slack – Sending messages using incoming webhooks](https://docs.slack.dev/messaging/sending-messages-using-incoming-webhooks/)
[^6]: [Microsoft Teams – Incoming Webhooks](https://learn.microsoft.com/en-us/microsoftteams/platform/webhooks-and-connectors/how-to/add-incoming-webhook)
[^7]: [GitHub – Create an issue](https://docs.github.com/en/rest/issues/issues#create-an-issue)
[^8]: [GitLab – Issues API](https://docs.gitlab.com/api/issues/)
