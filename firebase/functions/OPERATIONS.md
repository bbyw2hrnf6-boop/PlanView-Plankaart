# Firebase-Betrieb für PlanView

## Tagesbudget für KI

Für alle Konten der Firebase-App zusammen gelten **5 USD pro Kalendertag in Europe/Amsterdam**. Der Betrag steht als Dezimalzeichenfolge `PLANVIEW_DAILY_AI_BUDGET_USD` in `firebase/deployment-settings.json`. Änderungen erfordern eine neue Veröffentlichung der Function. Ein Wert von `"0"` pausiert KI-Aufrufe. Die Suchkontingente je Testkonto und Probezugang gelten zusätzlich. Die Kontoinhaberin oder der Kontoinhaber teilt das Projektbudget mit allen Nutzern.

Vor jedem OpenAI-Aufruf reserviert die Function einen geschätzten Höchstbetrag in einer Firestore-Transaktion. Bei einer Bauantragsfrage können zwei Reservierungen anfallen. Die Schätzung verwendet den vorhandenen datierten Preiskatalog, die UTF-8-Länge der Textanfrage mit 4096 Einheiten Reserve für die Formatierung, das Ausgabelimit und die höchsten hinterlegten Tarif-, Kontext- und Cachefaktoren des angeforderten Modells. Die Abrechnung verwendet die gemeldete Nutzung und das zurückgegebene Modell, aufgerundet auf ganze Millionstel USD. Eine nach Mitternacht eingehende Korrektur gehört zum ursprünglichen Buchungstag.

Bei unbekanntem Preis, fehlender Nutzung, Verbindungsabbruch oder Fehler beim Abrechnen bleibt die Reservierung für diesen Tag bestehen. Ein höherer gemessener Betrag wird vollständig erfasst. Unbekannte Anfrageformate oder ein nicht prüfbarer Zähler stoppen den Modellaufruf. Bei abgewiesener Reservierung bleiben die manuelle Suche und unabhängig verfügbare Quellen zugänglich. Ein Kontingentplatz wird zurückgegeben, wenn kein OpenAI-Aufruf erfolgte.

Das Budget begrenzt die lokale Kostenschätzung. Modellwechsel beim Anbieter, geänderte Preise oder abweichende Abrechnungen können zu einer anderen Rechnung führen. Es erfasst weder die lokale App noch Aufrufe außerhalb der Function, Kosten für Firebase, Routing und Quellen oder Steuern. Bei neuen Modellen oder Tarifänderungen den Katalog und die Reservierungsgrenze gemeinsam prüfen.

## Auswertung im Adminbereich

Die gemeinsame Budgetanzeige berücksichtigt offene Reservierungen und bleibt bei einem Wechsel der Nutzer- oder Zeitraumfilter unverändert. Die Nutzungsansicht umfasst 14 UTC-Kalendertage. Das Protokoll zeigt höchstens 100 Einträge. Die Tabelle nach Quelle und Modell nutzt die Tageswerte aller erfassten Suchanfragen im gewählten Zeitraum.

Jede Suchanfrage zählt einmal nach ihrer Hauptquelle. Unvollständige Abdeckung, fehlende Teilstrecken und teilweise verfügbare Dokumente zählen als Teilergebnisse. Ein Ausfall ohne verfügbare Dokumente kann auch bei HTTP 200 vorliegen. HTTP-Fehler werden separat gezählt. Für nicht auswertbare Antworten wird der Zustand als unbekannt angezeigt. Historische Daten ohne diese Felder bekommen keine nachträglich geschätzten Zustände. Ein Modellname stammt ausschließlich aus der erlaubten Liste. Adressen, Suchtexte, Antwortinhalte und Anbieterfehlermeldungen gehören nicht ins Protokoll.

## Aufbewahrung und Löschung

Die Function schreibt für neue oder regulär aktualisierte Datensätze den Firestore-Zeitstempel `expiresAt`. Die Zeiträume gelten als Vorgabe für die gesondert freizugebende Löschung. Die Anzeige blendet abgelaufene Rückmeldungen bereits vor der physischen Löschung aus. Eine nachträgliche Kategorisierung verlängert die Aufbewahrung nicht.

| Daten | Sammlung mit Präfix `planview_` | Frist |
| --- | --- | --- |
| Freitext, Kategorisierung und Suchbewertungen | `test_feedback`, `search_feedback` | 90 Tage ab Abgabe |
| Wiederholungsbelege und Suchreferenzen | `feedback_submissions`, `search_feedback_submissions`, `search_feedback_searches` | 90 Tage ab Abgabe |
| Schutz vor zu vielen Rückmeldungen | `feedback_limits`, `search_feedback_limits` | 1 Stunde ab letzter akzeptierter Abgabe |
| Einzelereignisse | `monitor_events` | 14 Tage ab Beginn der Anfrage |
| Messwerte je Tag und Nutzergruppe | `monitor_daily` | 90 Tage ab Ende des UTC-Tages |
| Tägliche und wöchentliche Zähler und Belege | `daily_quota`, `daily_reservations`, `weekly_quota`, `weekly_reservations` | 48 Stunden ab Kontingentwechsel in Amsterdam |
| Budgetzähler und Reservierungen | `ai_budget`, `ai_holds` | 14 Tage ab Ende des Buchungstages in Amsterdam |

Der Probezugang endet nach 30 Tagen. Während Probezugänge angeboten werden, bleibt in `planview_google_trials` der Hash der Anbieterkennung mit dem ursprünglichen Beginn gespeichert. So verlängert ein neu verknüpftes Konto seine Probezeit nicht. Bei Stilllegung der Probephase zuerst die Neuanmeldung schließen und die laufenden 30-Tage-Fristen abwarten. Danach diese Nachweise gesondert prüfen und zur Löschung freigeben. Einzelne Löschwünsche erfordern eine gesonderte Prüfung, da das Entfernen eines Nachweises eine erneute Anmeldung erlauben kann.

Keine pauschale Löschung für `planview_private` mit verschlüsselten Zugangsdaten und technischen Kurzzeitzählern, `planview_settings` mit der Modellwahl oder `planview_monitor_meta` mit dem Erfassungsbeginn. Die Zugangsdaten bleiben bis zur aktiven Entfernung gespeichert. Die Richtlinie betrifft ausschließlich die aufgeführten Firestore-Dokumente. Externe Protokolle, Sicherungen und Firebase-Authentifizierung sind getrennt zu prüfen.

### Getrennte Freigabe der TTL-Richtlinie

1. Die normale Veröffentlichung liest ausschließlich `firebase/firestore.indexes.json`. Das gesonderte Fragment `firebase/firestore.ttl.json` aktiviert für sich allein keine Löschung. Die TTL-Freigabe betrifft alle Dokumente der benannten Sammlungsgruppen mit einem gültigen `expiresAt`, auch bereits abgelaufene. Vorab betroffene Mengen, Fristen, Löschkosten und bestehende Feldregeln prüfen.
2. Erst nach Freigabe die Einträge aus `fieldOverrides` des Fragments in die bestehende Liste in `firebase/firestore.indexes.json` übernehmen. Bestehende Regeln einschließlich der Ausnahmen für verschlüsselte Felder beibehalten. Konflikte je Sammlung und Feld auflösen. Anschließend die reguläre Veröffentlichung mit Firestore-Indizes ausführen und die Aktivierung jeder TTL-Regel kontrollieren.
3. Alte Dokumente ohne Zeitstempel bleiben erhalten. Für deren Umstellung ist eine getrennte Freigabe erforderlich. Fristen aus ursprünglichem Erstellungsdatum, Datum in der Beleg-ID, letztem Ratenzeitpunkt oder Kontingentende bestimmen. Fehlende, mehrdeutige oder unplausible Daten zur Prüfung aussondern. Keine pauschale Rückdatierung oder Löschung.
4. Die automatische Löschung erfolgt asynchron. Nach Aktivierung in einer isolierten Testumgebung je Sammlung kurzlebige Testdaten und einen noch gültigen Kontrollsatz anlegen. Verschwinden der fälligen Dokumente und Fortbestand der Kontrollen getrennt prüfen. Das Entfernen einer Regel stellt gelöschte Daten nicht wieder her.

Der lokale Test `node --test tests/firebase-retention.test.mjs` wertet das Fragment gegen synthetische Dokumente aus. Er simuliert die Fälligkeit und macht keine Aussage über den Aktivierungsstatus oder den Zeitpunkt der Löschung in einer produktiven Datenbank.
