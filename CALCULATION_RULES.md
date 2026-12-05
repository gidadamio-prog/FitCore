# Berechnungsregeln

Implementierung: `src/domain/*.ts` · Tests: `tests/domain/*.test.ts`. Alle Werte sind Schätzungen.

## Energiebedarf
- **Mifflin-St Jeor:** BMR = 10·kg + 6,25·cm − 5·Jahre **+ 5** (männlich) bzw. **− 161** (weiblich). Referenz: 80 kg/180 cm/30 J./+5 → 1780 kcal.
- **Katch-McArdle** (optional, nur mit KF%): 370 + 21,6 · fettfreie Masse.
- **TDEE** = BMR × Aktivitätsfaktor: 1,2 / 1,375 / 1,55 / 1,725 / 1,9.
- **Zielkalorien:** Anpassung = Rate (kg/Woche) × 7700 kcal / 7. Standardraten: Abnehmen/Fett reduzieren −0,5 % KG/Woche, Rekomposition −0,15 %, Muskelaufbau +0,25 %, Kraft +0,1 %, sonst 0.
- **Sicherheitsgrenzen:** Defizit ≤ 25 % TDEE und ≤ 1000 kcal; Ziel ≥ max(1500 ♂ / 1200 ♀, 0,9 × BMR); Überschuss ≤ 500 kcal; Rate |≤ 1,5| kg/Woche. Bei Schwangerschaft, Stillzeit oder medizinischen Gründen: **kein automatisches Defizit** + Hinweis. Automatische Berechnungen nur ab 18 Jahren.
- Ergebnis wird gerundet; Formel, BMR, TDEE, Anpassung und Ziel werden angezeigt.

## Makronährstoffe
- Protein g/kg: Abnehmen/Fett/Rekomposition 2,0; Aufbau/Kraft 1,8; sonst 1,6; Strategie „proteinbetont“ +0,3.
- Fett: Anteil 30 % (ausgewogen) / 40 % (weniger KH) / 20 % (mehr KH) / 28 % (proteinbetont), mindestens 0,6 g/kg.
- Kohlenhydrate = Rest (nie negativ; sonst Fett auf Minimum + Warnung).
- Konsistenz: 4·P + 4·KH + 9·F vs. Kalorienziel; Toleranz ±25 kcal, Abweichung wird angezeigt.

## Nährwerte
- Skalierung: Wert = Wert/100 × Gramm; Rundung kcal ganzzahlig, Salz 0,01 g, sonst 0,1 g. Unbekannt bleibt unbekannt.
- Summen zählen unbekannte Werte separat (Hinweis „Mindestwerte“).
- kJ → kcal: ÷ 4,184. Natrium → Salz: × 2,5. mg/µg → g.
- **Etikett vs. Makros:** Gebucht wird der Etikettwert. Weicht Atwater (4/4/9, ohne Ballaststoffe/Alkohol) um > 15 % und > 10 kcal ab, erscheint ein Hinweis. Fehlen kcal auf dem Etikett, werden sie **nicht** aus Makros ergänzt.
- Rezepte: Summe der Zutaten; pro Portion = Gesamt / Portionen; pro 100 g = Gesamt / Gesamtgewicht. Unvollständige Zutaten werden benannt.

## Körper
- **US-Navy (Hodgdon & Beckett, Zoll):** ♂ 86,010·log10(Bauch − Hals) − 70,041·log10(Größe) + 36,76; ♀ 163,205·log10(Taille + Hüfte − Hals) − 97,684·log10(Größe) − 78,387. Eingaben cm → ÷ 2,54. Plausibilitätsbereich Ergebnis 2–65 %. Referenztests gegen separat (Python) berechnete Werte und Gegenprüfung mit der metrischen SI-Variante (±0,5 PP).
- Fettmasse = Gewicht × KF%; fettfreie Masse = Gewicht − Fettmasse.
- **Gewichtstrend:** Tagesmittel mehrerer Messungen; zeitgewichteter EMA α = 0,1/Tag (α_eff = 1 − 0,9^Δ Tage); keine Werte für fehlende Tage. 7-Tage-Mittel (Kalenderfenster). 7/14/30-Tage-Trend = lineare Regression in kg/Woche.
- **Zielprognose:** nur ≥ 7 Messungen über ≥ 14 Tage; ETA = (Ziel − Trend) / Steigung; Bereich aus Steigung ± 1,96 · Standardfehler.

## Training
- Volumen = Σ Gewicht × Wdh. abgeschlossener Sätze (Körpergewicht ohne Zusatzlast = 0). 3×10×60 = 1800 kg.
- Sätze pro Muskelgruppe: primär 1, sekundär 0,5.
- e1RM (Epley) = w·(1 + r/30), r = 1 → w; nur r ≤ 12.
- Rekorde: höchstes Gewicht, e1RM, meiste Wdh., Volumen/Einheit; zusätzlich Wiederholungsbestleistung je Gewicht.
- Progression (doppelte Progression): alle Sätze ≥ Wdh.-Max → +2,5 kg; zwei Einheiten mit Sätzen < Wdh.-Min → −10 %; sonst halten.
- **Energie (Netto-MET):** (MET − 1) × kg × h. Kraft MET 5; Laufen ≈ km/h (6–16); Gehen 2,8–5; Rad 4–12 nach Tempo; Schwimmen/Rudern 7; Crosstrainer 5; eigene Sportart 2 + 0,7·RPE. Ohne erfasstes Körpergewicht: 0 kcal + Hinweis.

## Kalorienziel je Mahlzeit
- Tagesbudget = Kalorienziel der Zielversion + angerechnete Trainings-kcal (wie Energiebilanz).
- Aufteilung in % je Mahlzeit (Standard Frühstück 25 / Mittag 35 / Abend 30 / Snacks 10, eigene Mahlzeiten 0). Anteile werden auf ihre Summe normiert (Summe 0 → gleichmäßig).
- Ganzzahlige Verteilung nach der Methode der größten Reste: Die Mahlzeitziele ergeben immer exakt das Tagesbudget.
- Anpassung im Tagesverlauf: Mahlzeiten mit Einträgen gelten als gegessen, in der Reihenfolge ihres ersten Eintrags. Jede gegessene Mahlzeit behält das Ziel, das galt, als sie begonnen wurde. Rest = Tagesbudget − bereits gegessene kcal (nie < 0) wird auf die offenen Mahlzeiten im Verhältnis ihrer Anteile verteilt (alle offenen 0 % → gleichmäßig).
- Punktlandung: |gegessen − gültiges Ziel| ≤ max(10 % des Ziels, 20 kcal); Ziel 0 zählt nie. Perfekter Tag: ≥ 3 Punktlandungen und keine gegessene Mahlzeit verfehlt.

## Energiebilanz
- anrechenbar = max(0, Σ Trainings-kcal − bereits enthaltene kcal (falls „Training im Aktivitätsfaktor“)); angerechnet = anrechenbar × Quote.
- **Verbleibend = Ziel + angerechnet − gegessen** (2000 + 300 − 1500 = 800).
- Trainings werden per ID dedupliziert; Workout-Abschluss ist idempotent; Ausdauer-Duplikat = gleiche Sportart, Start ±5 min, gleiche Dauer.

## Statistik & Coach
- Fehlende Tage = Lücke (null). Zielerreichung = Tage mit |kcal − Ziel| ≤ 10 % / auswertbare Tage; Lücken werden ausgewiesen. Protein erreicht = ≥ 90 %.
- Coach: Gewichtsaussagen erst ab ≥ 7 Messungen über ≥ 14 Tage (letzte 28 Tage), sonst Einschränkungshinweis. Vorschläge ±150 kcal (Halten ±100), nie unter die Untergrenze, nur nach Bestätigung; jede Aussage mit Datengrundlage und Begründung; Zusammenhänge als Korrelation formuliert.
- Erwartete Gewichtsänderung aus Bilanz = Ø Tagesbilanz × 7 / 7700 (nur Wochen mit ≥ 4 Tagen).

## RPG (Held, Bosse, Arena)
- Alles wird aus den echten Einträgen abgeleitet; gespeichert werden nur Held, Käufe und Rivalen. Jede EP wird dem Tag zugeordnet, an dem sie verdient wurde (Feldzug: Wochenende bzw. heute, Saison: Monatsende bzw. heute).
- Zusätzliche EP: Punktlandung 5 (max. 4/Tag), perfekter Tag 15, Comeback 50 (≥ 7 trainingsfreie Tage davor, max. alle 14 Tage), Schatten-Duell gewonnen 40 (abgeschlossene Woche), Meisterschaftsstufe 25, Feldzugs-Boss 150, Kolosseum-Sieg 200.
- Stufe L = ⌊√(EP/40)⌋ + 1 (max. 99). Attribut-Stufe = 1 + ⌊1,5·√Punkte⌋; Punkte: Stärke = Volumen/500 + 5·PR, Ausdauer = Ausdauerminuten/10 + km, Disziplin = 2·Protokolltag + Punktlandung + 2·Proteintag + 5·Feldzug, Vitalität = 2·Trinkziel + 2·Erholung + Messung, Gewandtheit = Mobility-Sätze/2. Klassen-Hauptattribut × 1,1.
- Tagesschaden: Volumen/40 + 4·Ausdauerminuten + (20 Protokoll + 15 Protein + 15 Kalorienziel + 10·Punktlandung) + (10 Trinkziel + 10 Erholung + 5 Messung) + 8·Mobility-Satz + 40·PR (max. 5). Klassenbonus: Legionär Kraft × 1,25; Gladiator PR × 1,5, Beweglichkeit × 1,25; Cursor Ausdauer × 1,25; Stratege Disziplin und Vitalität × 1,25. Kein Schaden für Defizit.
- Feldzug: 12 Bosse (1.000 … 30.000 LP), Überschuss geht auf den nächsten über, danach endlos 30.000 LP. Kolosseum: 4.500 LP Schaden je Kalendermonat.
- Schatten-Duell: Woche vs. Woche 4 Wochen davor (laufende Woche: gleich viele Tage) in Einheiten, Volumen, Protokolltagen, Ausdauerminuten; gewonnen bei mehr Siegen als Niederlagen, nur wenn die Schattenwoche Daten hat.
- Meisterschaft: Bankdrücken, Kniebeuge, Kreuzheben, Schulterdrücken (LH), Langhantelrudern über e1RM ÷ Körpergewicht (Richtwerte Männer, Frauen × 0,65; Orientierung, keine Norm); andere Übungen über Steigerung des besten e1RM gegenüber der ersten Einheit (+10/25/50/100 %). e1RM nur aus Sätzen ≤ 12 Wdh.
- Kampfwert = Summe der EP der letzten 28 Tage (startunabhängig vergleichbar); Ø EP/Woche = Gesamt-EP ÷ max(7, Tage seit erstem aktiven Tag) × 7. Denare = ⌊EP/10⌋ − Käufe.
- Teilen: Code „FC1.<base64url(JSON)>.<FNV-1a-Prüfsumme>“ enthält nur Spielwerte (Name, Klasse, Wappen, Titel, Stufe, EP, Kampfwert, Ø/Woche, Tage seit Start, Bosse, Kolosseum-Siege, Datum). Keine Körper- oder Ernährungsdaten. Prüfsumme erkennt Übertragungsfehler, nicht Manipulation.

## Ausrüstung, Erscheinungsbild, Klasse und Lebensweg
- Ausrüstung ist rein kosmetisch (kein Einfluss auf Schaden, EP oder Kampfwert). 6 Slots; Zweihandwaffen leeren die Nebenhand, Nebenhand bei Zweihandwaffe tauscht auf eine Einhandwaffe.
- Start-Set der eigenen Klasse ist Gewöhnlich. Achievement-Teile: Bronze = Selten, Silber = Episch, Gold = Legendär. Tragbar: Selten ab Rang 1, Episch ab Optio (5), Legendär ab Primus Pilus (7); höhere Freischaltungen werden bis dahin in der höchsten erlaubten Seltenheit getragen. Set-Aura bei 3 getragenen Teilen derselben Kategorie.
- Erscheinungsbild-Stufe = ⌈Rang/2⌉ (1–5).
- Klasse bestimmt Trainingsfokus, empfohlene Vorlagen und einen zusätzlichen wöchentlichen Klassen-Feldzug (Legionär 3 Krafteinheiten, Gladiator 4 Einheiten, Cursor 120 Ausdauerminuten, Stratege 5 Tage Protein- und Trinkziel).
- Lebensweg ist eine Oberfläche für das Ernährungsziel: Asket = Fettabbau (high protein), Stoiker = Rekomposition (high protein), Epikureer = Muskelaufbau (ausgewogen); gleiche Berechnung und Sicherheitsgrenzen wie der Zielrechner, Wechsel legt eine neue Zielversion an.
- Geheime Erfolge: Frühaufsteher (Training vor 7 Uhr), Doppelschicht (2 Einheiten an einem Tag), Säulen des Reiches (8 Wochen in Folge Beintraining), Wiedersehen (PR innerhalb 7 Tagen nach Comeback), Stoische Ruhe (30 Tage in Folge Kalorienziel ± 10 %). Belohnung: Titel und 50–150 Denare.

## Grundkörper des Helden

Der Held zeigt einen von 12 Körperbauten (`src/domain/bodyType.ts`). Er ist unabhängig vom Rang – Rang und Erfolge zeigt die Ausrüstung.

- **Eingaben:** Gewicht als 7-Tage-Durchschnitt, letzter gemessener KFA (sonst Profil-KFA, sonst Schätzung nach Deurenberg: 1,2·BMI + 0,23·Alter − 16,2 bzw. − 5,4 bei Frauen; Anzeige „geschätzt“), letzte Größe.
- **FFMI** (normalisiert, Kouri 1995): fettfreie Masse / Größe² + 6,1·(1,8 − Größe in m).
- **Muskel-Score** = FFMI − 0,2·max(0, KFA − 15). Mehr Fett bringt auch ohne Training mehr fettfreie Masse; ohne Korrektur würden schwere Untrainierte als Strongman erscheinen.
- **Stufen:** KFA < 12 · 12–18 · 18–25 · 25–32 · ≥ 32 % (Frauen + 9 Punkte); Muskel-Score < 19 · 19–21,5 · 21,5–23,5 · 23,5–25,5 · ≥ 25,5.
- **Hysterese:** Eine Stufe wechselt erst, wenn die Grenze um 0,7 KFA-Punkte bzw. 0,3 Score-Punkte überschritten ist. Die Historie wird Tag für Tag durchlaufen, daher ohne gespeicherten Zustand reproduzierbar.

| Muskel \ KFA | < 12 | 12–18 | 18–25 | 25–32 | ≥ 32 |
| --- | --- | --- | --- | --- | --- |
| untrainiert | Dünn | Schlank | Durchschnitt | Übergewichtig | Adipös |
| leicht trainiert | Fit | Fit | Kräftig | Übergewichtig | Adipös |
| trainiert | Athletisch | Athletisch | Muskulös mit Bauch | Kräftig | Adipös |
| sehr muskulös | Bodybuilder | Bodybuilder | Muskulös mit Bauch | Strongman | Strongman |
| extrem | Bodybuilder | Bodybuilder | Strongman | Koloss | Koloss |

## Kampf gegen den Feldzug-Boss

Nach „Training abschließen“ und „Mahlzeit abschließen“ kämpft der Held gegen den aktuellen Boss (`src/domain/battle.ts`). Der Feldzug selbst bleibt unverändert aus den Tagesdaten berechnet – der Kampf inszeniert nur den Zuwachs.

- **Schaden des Kampfs** = Gesamtschaden jetzt − Gesamtschaden beim letzten Kampf (`settings.battleAck`, beim ersten Start still initialisiert). Alles seit dem letzten Kampf zählt mit (z. B. Wasser, Wiegen). Kein Zuwachs → kein Kampf.
- **Angriffe:** höchstens 4, nach Bereichen im Verhältnis des heutigen Tagesschadens; der stärkste kommt zuletzt. Besiegt ein Angriff den Boss, wird er geteilt und der Rest trifft den nächsten Boss.
- **Abgeschlossene Mahlzeiten** werden je Tag gespeichert (`settings.closedMeals`, letzte 14 Tage) und können nur heute abgeschlossen werden.
- Feiern (Bestleistung, Boss besiegt, Abzeichen …) erscheinen erst nach dem Kampf. Mit „Animationen reduzieren“ erscheint direkt das Ergebnis.

## Trainingsdauer nachträglich korrigieren

Wurde „Training abschließen“ vergessen, lässt sich die Dauer in der Zusammenfassung per Minuten oder Endzeit korrigieren (`updateWorkoutDuration`, 1–600 min). Ende = Start + Dauer; die geschätzte Trainingsenergie wird mit der neuen Dauer neu berechnet (gleiche MET-Formel). Ein manuell gesetzter kcal-Wert bleibt unverändert und hat weiterhin Vorrang.

## Quest-Brett (Feldzug der Woche) und Tagesaufträge

Ab 23.11.2026 (`QUEST_BOARD_START`, `src/domain/quests.ts`); ältere Wochen behalten die bisherigen Wochen-Feldzüge.

- **Angebote:** Jede Woche 5 Aufträge (mind. 2 Training, 2 Ernährung, 1 Alltag), zufällig aus einem Pool von ca. 20 – je Woche anders, innerhalb der Woche stabil. Du wählst 3; die Wahl gilt bis Sonntag.
- **Ziele:** aus deinem Schnitt der 4 Wochen davor, meist „Schnitt + 1“ bzw. +10–25 % (z. B. Schnitt 2 Einheiten → 3× trainieren; Protein an 3 Tagen → an 4 Tagen). Feste Untergrenzen verhindern zu leichte Ziele.
- **Ernährungs-Aufträge:** u. a. „Festmahl des Herkules“ (2 Tage ≥ 120 % Protein) und „Fastentag des Asketen“ (1 Tag mit 75–90 % des Kalorienziels, mind. 2 Mahlzeiten erfasst; zählt erst am Folgetag; unter 75 % zählt bewusst nicht).
- **EP:** je erfülltem Feldzug 100, alle drei +100 Bonus.
- **Tagesaufträge:** an ca. 60 % der Tage einer aus 11 (z. B. „Trainiere heute“ – an Plantagen häufiger –, „Eilmarsch: Schrittziel + 2.000“, „Proteinration +10 %“); stabil je Datum; 40 EP.
- **Schritte:** manuell je Tag (`recovery.steps`), Tagesziel in den Einstellungen (Standard 8.000); Ziel erreicht = 10 EP.

## Makroziele am Trainingstag

Angerechnete Trainings-kcal (siehe Anrechnungsquote) erhöhen auch die Makroziele: 70 % als Kohlenhydrate, 15 % Protein, 15 % Fett (`trainingDayMacros`). Ohne Anrechnung (0 %) bleiben die Ziele gleich – die App weist an Trainingstagen darauf hin.


## Backup und Erinnerung
- „In OneDrive sichern“ übergibt das vollständige Backup ans Teilen-Menü des Handys (Web Share API). Android-Chrome erlaubt dort keine `.json`-Dateien, deshalb heißt die Datei `fitcore-backup-<Datum>.txt` (Inhalt = JSON-Backup). Ohne Teilen-Funktion (Desktop) wird die Datei heruntergeladen. Wiederherstellen akzeptiert `.json` und `.txt`.
- Jede Sicherung (Teilen oder Herunterladen) setzt `lastBackupAt`. Abbruch im Teilen-Menü zählt nicht.
- Erinnerung auf „Heute“: noch nie gesichert und Profil ≥ 3 Tage alt, oder letztes Backup ≥ 7 Tage alt. „Später“ blendet sie 2 Tage aus.

## Merkmal- und Helm-Ebenen
- Raster 1024 × 1536, Ebenenfolge Grundkörper → Narbe → Bemalung → Bart → Frisur → Augen → Helm. Haare und Bärte werden grau geliefert und im Code eingefärbt (`HAIR_COLORS`). Echte Helme blenden die Frisur aus, Kränze/Diademe nicht (`helmetHidesHair`). Katalog: `src/domain/appearance.ts`.

## Frisuren, Bärte und Farben
- 24 Frisuren und 23 Bärte als graue Ebenen (`scripts/traits/process.py` zerlegt die gelieferten Sammelbilder, setzt jede Ebene automatisch auf den Kopf – Haaransatz bzw. Mund/Kinn – und speichert die Lage in `src/domain/traitLayout.ts`). Ringe/Perlen liegen als ungefärbte Schmuck-Ebene darüber.
- Einfärben per SVG-Verlaufsabbildung (dunkel → Farbton → Glanz). Bartfarbe folgt der Haarfarbe, solange sie gleich ist.
- Freischaltung: Start je 5 Frisuren/Bärte und 5 gedeckte Farben; jeder Feldzug-Boss (inkl. erstem Barbarenheer) gibt 1 Frisur + 1 Bart (Gallia/Britannia zusätzlich Kupfer/Waidblau); Rest über Ränge (Miles, Decanus, Signifer, Optio, Centurio, Tribunus, Legatus, Imperator) und Abzeichen. Nicht freigeschaltete Auswahl fällt auf Grundschnitt/Dunkelbraun zurück.

## Tattoos, Narben, Brillen
- Tattoos und Narben liegen im Schablonenrahmen der Lieferung (Rumpf/Arme/Beine gestaucht). `scripts/traits/process_extras.py` erkennt je Grundkörper aus der Silhouette Rumpf, Arme und Beine (`BODY_PARTS`); in der App wird jeder Schablonen-Bereich (`TATTOO_TEMPLATE`) einzeln auf seinen Körperbereich gelegt und auf die Hautsilhouette maskiert.
- Narben: eine wählbar; Platz je Narbe in `SCAR_PLACE` (Gesicht, Rumpf, Arm, Bein). Brillen/Augenklappen sitzen wie Frisuren fest am Kopf; klare Gläser werden durchsichtig gemacht.
- Freischaltung: Tattoos 2 zum Start + 1 je Boss; Narben 3 zum Start, Rest über Ränge/Abzeichen; Brillen 3 zum Start, Rest über Ränge/Abzeichen. 3 Zusatz-Frisuren über Abzeichen (Rezepte, Wasser, Protein).

## Zubereitung (roh/trocken vs. gekocht)
- Beim Kochen ändert sich das Gewicht (Wasser), nicht der Nährstoffgehalt. Nährwerte pro 100 g wie gewogen = Bezugswerte × Ausbeute(Bezug) / Ausbeute(gewogen); Ausbeute = Gewicht nach Zubereitung / Rohgewicht.
- Richtwerte (aus USDA roh vs. gegart): Reis 2,8 (365 → 130 kcal), Nudeln 2,35, Quinoa 3,0, Linsen 3,0, Kichererbsen 2,3, Kartoffeln gekocht 0,9 / Ofen 0,8, Hähnchen-/Putenbrust gegart 0,73.
- Erkennung über den Namen (mit Ausschlüssen wie Reiswaffeln, Chips, Tortellini). Bezugszustand: „gekocht/cooked“ im Namen oder kcal unter einer Schwelle (z. B. Reis < 230 kcal/100 g) = bereits gegart, sonst Rohware.
- Der Eintrag speichert die umgerechneten Bezugswerte und die Zubereitung (`prep`); Mengenänderung und „wie zuletzt“ behalten sie.
- 28 Grundnahrungsmittel mit Durchschnittswerten (offline, Quelle „Grundnahrungsmittel“); in der Suche nach eigenen/gespeicherten Lebensmitteln gelistet.

## Rüstung
- 36 Sets (Reihenfolge der Lieferung: 10 Stoff, 10 Leder, 10 Schwer, 6 Boss) mit je Kopf, Brust, Arme, Hose, Stiefel – frei kombinierbar; alle 5 Teile eines Sets = Set-Bonus (Leuchten in Klassenfarbe). Neuer Slot „Brust“; die alten bildlosen Rüstungsteile (Kopf/Hände/Hose/Schuhe) sind ersetzt, Waffen und Schilde bleiben.
- Freischaltung: Start-Set „Novize“ (ohne Kopf angelegt); Ränge 2–10 je ein Set; jeder Feldzug-Boss ein Set (Boss-Sets nur so); Markt pro Teil (Stoff 40–112, Leder 100–208, Schwer 200–398 Denare; Leder ab Rang 3, Schwer ab Rang 5); Beute nach jedem Kampf mit 35 % Chance + je besiegtem Boss ein sicheres Teil (nur nicht Besessenes aus erlaubten Klassen, reproduzierbar aus dem Kampfschlüssel).
- Platzierung: `scripts/armor/process.py` erkennt je Grundkörper Schulterlinie, Rumpf, Hüfte, Arme (vom Achselansatz bis zu den Fingerspitzen verfolgt), Knie und Füße. Brust: Breite = max(Schulter × 1,14; Rumpf × 1,22), Länge mit Rumpf-Faktor; Hose: Taille bis Knöchel; Arme entlang des Unterarms gedreht; Stiefel je Fuß; Kopfteile wie Frisuren am Gesicht. Kopfteil verdeckt die Frisur.
- Waffen-Aura: Haupt- und Nebenhand aus derselben Kategorie (vorher drei Teile).

## Set-Boni, Ausblenden, Rüstungsfarben
- Komplettes Set (alle 5 Teile angelegt, auch ausgeblendete) = Set-Bonus. Stärke je Klasse: Stoff 5 % / −500 Schritte, Leder 10 % / −1.000, Schwer 15 % / −1.500, Boss 20 % / −2.000 (Beute max. +15 Prozentpunkte); Boss-Sets haben zwei Boni.
- Arten: Schrittziel senken (nie unter 3.000), +% EP aus Training (Workout, Cardio, Bestleistung), +% EP aus Ernährung (Protokoll, 3 Mahlzeiten, Protein, Kalorien, Punktlandung, perfekter Tag, Wasser), +% Schaden gegen Bosse, +Prozentpunkte Beute-Chance, +% Denare (Anteil der EP des Tages / 10).
- Gilt nur für Tage, an denen das Set getragen wurde: `setBonusLog` speichert, ab welchem Tag welches Set komplett war (Wechsel am selben Tag: letzter Stand zählt). Kein rückwirkender Bonus.
- Ausblenden: Teil bleibt angelegt (Set-Bonus bleibt), wird aber auf der eigenen Figur nicht gezeichnet – z. B. Kopfteil aus, Frisur sichtbar.
- Rüstungsfarbe färbt roten/purpurnen Stoff (bei Stoff-/Ledersets ohne Rot den Hauptstoff); Gold, Metall, Haut und Hände bleiben. Start: Original, Nachtblau, Rabenschwarz; weitere über Ränge, Abzeichen und Bosse.

## Weltkarte (Phase 1)
- 12 Regionen einer mittelalterlichen Fantasy-Welt in fester Reihenfolge, je mit Hauptstadt und Boss (die bisherigen 12 Bosse). Betreten: voriger Boss besiegt und Heldenstufe ≥ 1/3/5/…/23. Wegenetz je Region: Gegnertrupps, Lager, Kreuzung, Elite, Hauptstadt, Abzweige mit Dorf, Gegner und Truhen. Nebel: sichtbar sind besuchte Orte und ihre Nachbarn.
- Aktionspunkte (nur aus echtem Verhalten, ab Start der Karte): Tag protokolliert 1, Krafttraining 2 (max. 2/Tag), Ausdauer 1, Schrittziel 1, Tagesauftrag 1, Wochen-Feldzug 1, alle drei Feldzüge +2, neuer Rang 3. Start 5 AP, Speicher höchstens 15 (Tagesbilanz: min(15, Stand + verdient − ausgegeben)).
- Kosten: Wegstück 1, Gegnertrupp 2, Elite 3, Truhe 1, Belagerung 3 (einmal pro Tag). Unbesiegte Gegner blockieren den Weiterweg; geschlagene Trupps kehren nach 7 Tagen zurück (Beute erneut möglich).
- Kampfwerte: Angriff = 6 + 1,6 × Stufe + Waffe (6/10/15/22 nach Seltenheit, Zweihand × 1,35); Verteidigung = 0,6 × Stufe + Rüstung (Stoff 2, Leder 4, Schwer 7, Boss 10 je Teil × Slot-Gewicht Kopf 1, Brust 1,6, Arme 0,8, Hose 1,2, Stiefel 0,8) + Nebenhand (4/6/9/13); Leben = 60 + 10 × Stufe + 2 × Rüstung. Kampfkraft = 2 × Angriff + 1,5 × Verteidigung + Leben / 5. Kampfgeist: an Trainingstagen +15 % Angriff.
- Gegner werden aus einem Referenz-Helden der Region abgeleitet (Mindeststufe + 1, regionstypische Ausrüstung): Trupp ≈ 3–4 Runden, Elite ≈ 5–6 Runden (Ausrüstungsprüfung), Boss ≈ 32 Runden. Kampf rundenweise mit ±10 % Streuung, reproduzierbar aus Ort und Zeitpunkt; Trupp/Elite max. 8 Runden, sonst Rückzug.
- Boss-Belagerung: höchstens 6 Runden und höchstens 25 % der Boss-LP pro Angriff, ein Angriff pro Tag → mindestens 4 Tage je Boss. Boss-LP bleiben zwischen den Angriffen. Training erzeugt keinen Bossschaden mehr (Kolosseum und Schatten-Duell unverändert).
- Beute: Trupp 40 % Rüstungsteil, Elite sicher ein Teil, Truhe 65 % Teil sonst Denare, Boss sicher ein Teil + Boss-Set (wie bisher) + 100 + 40 × Regionsnummer Denare. Rüstungsklassen nach Region (1–3 Stoff, 4–6 Stoff/Leder, ab 7 Leder/Schwer).
- Kartenbild (1.22.1): gemalte Weltkarte `weltkarte.webp` (1060 × 1484, Weltkoordinaten × 1600/1060). Alle 121 Orte sind von Hand auf das Bild gesetzt: Hauptstädte auf den Burgen, gemalte Orte als Dörfer/Lager mit ihrem Namen (Hügelfurt, Finsterhain, Nebelhafen, Weidmark, Drachenpass, Löwenrast, Deltahafen, Felswacht, Dünenrast, Steppenlager, Kaiservorstadt; Kronenwacht trägt die Elite des Throns der Könige). Abzweige je Region anpassbar (z. B. Finsterhain hinter Teutoburg als Weg zu den Nebelinseln). Wege dezent als Tinte, Beschriftung der Hauptstädte kommt vom Bild.
- Übernahme: Bosse, die im alten Feldzug bereits besiegt waren, gelten als eroberte Regionen (aufgedeckt, Gegner frei); der Held startet in der letzten eroberten Hauptstadt.

## Krankentage
- Auf „Heute“ unter den Serien: „Krank?“ meldet heute (und auf Wunsch gestern) als Krankentag; nur diese beiden Tage, nachträglich nicht. Zurücknehmen jederzeit („Doch fit“).
- Ernährungs-Serie: ein Krankentag ohne Protokoll zählt nicht mit, bricht die Serie aber nicht und verbraucht kein Schild. Gleiches gilt für den Stoiker (Kalorienziel-Serie).
- Trainings-Serie: eine Woche mit mindestens 2 Krankentagen und ohne Training zählt nicht, bricht die Serie aber nicht (1 Krankentag reicht nicht).
- Tagesauftrag am Krankentag: „Heiltrank“ – Trinkziel erreichen (40 EP, 1 AP wie jeder Tagesauftrag). Schritt- und Trainingsziel sind keine Pflicht (es gab dort ohnehin keine Abzüge).
- Rüstung ausblenden: Knopf „Rüstung anzeigen“ direkt unter der Figur (je Teil oder alle), zusätzlich oben im Inventar des Platzes.

## Startseite „Lager“ (1.24.0)
- Oben steht der Held im Lager (gemaltes Lagerbild `lager_lager_N`, bis dahin ein gezeichneter Platzhalter) mit Stufe, Erfahrung bis zur nächsten Stufe, Aktionspunkten und Kampfwert; antippen öffnet den Charakterbogen.
- Darunter Stationen als Bildszenen (Motiv rechts, Werte links): Proviant (Kalorien, Makros, Lebensmittel/Mahlzeit kopieren), Übungsplatz (Plantag, Training starten, letzte Einheit, Einheiten der Woche), Wanderpfad (Schritte), Brunnen (Trinkziel, +250 ml), Heilerzelt (Gewicht, Trend, Schlaf und Erholung), Kartentisch (AP, eroberte Regionen → Weltkarte). Danach „Rat des Lagers“ (Coach und Ernährungshinweise).
- Ausbaustufen I–IV je Station aus echtem Verhalten (Gesamtzahl seit Beginn):
  - Lager: Rang 1 / 3 / 6 / 9 – Zelt, Feldlager, Holzhütte, Burghof
  - Proviant: 0 / 7 / 30 / 90 Protokolltage – Reiserucksack, Packesel, Vorratswagen, Proviantlager
  - Übungsplatz: 0 / 10 / 40 / 100 Trainingseinheiten – Übungswiese, Kampfschule, Trainingsplatz, Arena
  - Wanderpfad: 0 / 7 / 30 / 90 Tage Schrittziel – Feldweg, Gepflasterter Weg, Handelsstraße, Kaiserstraße
  - Brunnen: 0 / 7 / 30 / 90 Tage Trinkziel – Dorfbrunnen, Quellhaus, Zierbrunnen, Thermen
  - Heilerzelt: 0 / 7 / 30 / 90 Messtage (Gewicht oder Erholung) – Heilerzelt, Kräutergarten, Hospiz, Tempel der Heilung
  - Kartentisch: 0 / 2 / 5 / 9 eroberte Regionen – Kartentisch, Kriegszelt, Kommandoturm, Kriegsrat
- Bilder `lager_<station>_<stufe>.webp`; fehlt ein Stufenbild, zeigt die Szene das höchste vorhandene darunter.

## Beutetabelle und Rüstungsfarbe (1.24.1)
- Rüstung fällt nur aus dem Fenster der Region (Klasse + Stufe I–X innerhalb der Klasse): Arvernerhöhen Stoff II–IV, Dunkelwald Stoff III–V, Nebelinseln Stoff IV–VII, Hirtenland Stoff VI–IX + Leder I–II, Drachenberge Stoff VIII–X + Leder I–IV, Löwensteppe Leder III–VI, Sobeks Delta Leder V–VIII, Gipfelreich Leder VII–X + Schwer I–II, Reiterwüste Leder IX–X + Schwer I–IV, Hunnensteppe Schwer III–VI, Thron der Könige Schwer V–VIII, Kaiserstadt Schwer VII–X.
- Die oberste Stufe eines Fensters ist selten: nur Elite, Truhe und Boss können sie fallen lassen, normale Gegner nicht. Das Kartenblatt zeigt „Mögliche Beute“.
- Rüstungsfarbe zusätzlich direkt am Charakterbogen („Rüstung: Farbe & Anzeige“), nicht nur unter Aussehen → Farben.

## Waffen (1.25.0)
- 100 Waffen: 12 Arten in Stufen (Schwert, Dolch, Stangenwaffe, Kampffäuste, Schild, Foliant je 10; Beil, Streitkolben, Säbel, Bogen, Streitaxt, Kriegshammer je 5) plus 10 Boss-Unikate. Qualität q 0–9: 10er-Reihen = Stufe I–X, 5er-Reihen = Stufe I, III, VI, VIII, X.
- Werte: Haupthand Angriff = (5 + 2,2·q) × Artfaktor (Dolch 0,9 · Schwert/Säbel 1,0 · Beil/Kolben 1,05 · Fäuste/Bogen 1,3 · Stangenwaffe 1,35 · Streitaxt 1,4 · Kriegshammer 1,45). Schild Abwehr = 4 + 1,3·q; Foliant Abwehr ×0,6 plus Angriff 1,5 + 0,8·q. Boss-Waffen mit eigenem Faktor (1,15–1,55).
- Zweihand (Fäuste, Bogen, Streitaxt, Kriegshammer, Stangenwaffe, einige Boss-Waffen) blockiert die Nebenhand.
- Start je Klasse (Stufe I): Legionär Holzschwert + Holzschild, Gladiator Speer, Cursor Eisendolch + Wanderbuch, Strategos Stachelkeule + Wanderbuch. Die alten Waffen sind ersetzt; frühere Käufe der alten Start-Waffen werden erstattet.
- Markt: Stufe I ab Rang 1, II ab Rang 3, III ab Rang 5, IV ab Rang 7, V ab Rang 9; Preis (30 + 22·q) Denare, Zweihand ×1,4. Höhere Stufen nur über Beute, Abzeichen, Bosse.
- Beute: Waffenfenster je Region (Arvernerhöhen I–III … Kaiserstadt IX–X), oberste Stufe nur bei Elite/Truhe/Boss; Chance Gegner 15 %, Elite 50 %, Truhe 35 %, Boss 100 %; nie doppelt.
- Abzeichen geben feste Waffen je Stufe (Bronze/Silber/Gold), z. B. Rekordjäger → Legionärsschwert / Prätorianerklinge / Kaiserklinge.
- Boss-Waffen: Nebelinseln Nebelklingen, Hirtenland Kettensichel, Drachenberge Falx, Löwensteppe Löwenkreis, Sobeks Delta Klingenfächer, Gipfelreich Adlerflegel, Reiterwüste Parthische Armbrust, Hunnensteppe Horn des Etzel, Thron der Könige Siegel der Könige, Kaiserstadt Zepter des Palatiums.
- Gegner richten sich nach einem Referenz-Helden mit Einhandwaffe + Schild der unteren Stufe des Regionsfensters.
- Figur: Haupthand links im Bild, Nebenhand rechts; Griffpunkt, Länge und Neigung je Art (`src/domain/weaponHold.ts`), Handpunkt aus der Arm-Ebene jedes Grundkörpers. Waffen lassen sich wie Rüstung ausblenden. Prüfansicht aller Körper: `#/vorschau?main=…&off=…&set=…`.

## Inventar (1.26.0)
- Neuer Reiter „Inventar“ in der Ruhmeshalle (auch über „Inventar“ am Charakterbogen): alle gesammelten Waffen und Rüstungsteile als Raster.
- Zähler: Waffen x/100, Rüstungsteile x/180, komplette Sets x/36 und Anteil der ganzen Sammlung.
- Filter Alle/Waffen/Rüstung und nach Platz; Sortierung: Angelegtes zuerst, dann nach Seltenheit und Stufe. „Auch noch fehlende zeigen“ blendet Gesperrtes grau ein.
- Antippen: Details mit Art/Stufe bzw. Set, Seltenheit, Angriff/Abwehr, Set-Fortschritt und Set-Bonus; bei fehlenden Teilen der Weg zur Freischaltung; Anlegen bzw. ganzes Set anlegen.

## Schmiede (1.27.0)
- Jedes eigene Teil lässt sich von +0 auf +10 verbessern, ohne Fehlschlag. Je Stufe +6 % Angriff bzw. Abwehr (+10 = +60 %).
- Kosten je Zielstufe: +1–+3: 2/3/4 Eisen · +4–+6: 3 Eisen + 1/2/3 Silber · +7–+9: 2 Silber + 1/2/3 Gold · +10: 4 Gold + 1 Reliquie. Boss-Waffen und Boss-Rüstung brauchen ab +6 zusätzlich je 1 Reliquie.
- Material: Sieg gegen Gegner 1–2 Eisen (ab Region 4 Chance auf Silber, ab Region 8 auf Gold), Elite 2 Eisen + 1–2 Silber (ab Region 7 Chance auf Gold), Truhe 2 Eisen + Chance auf Silber/Gold, Boss-Sieg 2 Silber + 2 Gold + 1 Reliquie, Belagerung ohne Sieg 1 Eisen.
- Zerlegen: nur eigene Beute- oder Kaufteile, nicht angelegt, keine Boss-Stücke, keine Start-/Abzeichen-Ausrüstung. Ertrag nach Seltenheit (Gewöhnlich 2 Eisen · Selten 3 Eisen + 1 Silber · Episch 2 Silber + 1 Gold · Legendär 2 Gold) plus ein Teil der investierten Stufen. Das Teil kann später erneut als Beute fallen; Denare werden nicht erstattet.
- Pech-Ausgleich: nach 4 Siegen/Truhen ohne Ausrüstung fällt beim 5. sicher ein Teil („Glück des Tapferen“), Niederlagen zählen nicht.
- Alles abgeleitet aus `worldLog` (Material je Ereignis) und `forgeLog` (Verbessern/Zerlegen).

## Rezepte (1.28.0)
- Zutaten per Stück: Lebensmittel mit Stückgrößen (Ei S/M/L/XL mit 45/52/60/67 g essbarem Anteil, Zwiebel, Knoblauchzehe, Banane, Brötchen, Scheibe Brot …) starten mit 1 Stück (Ei: Größe M) und werden per −/+ gezählt; Gramm = Anzahl × Stückgewicht. Einheit jederzeit auf Gramm oder eine andere Größe umstellbar.
- Suche im Rezept wie beim Essen eintragen: Gespeichertes + Grundnahrungsmittel sofort, online (Open Food Facts/USDA) automatisch ab 3 Zeichen, wenn die Online-Suche erlaubt ist. 65 Grundnahrungsmittel inkl. Mehl, Zucker, Backpulver, Milch, Sahne, Käse, Gemüse, Obst.
- Ohne Suchbegriff: „Schnell hinzufügen“ der meistgenutzten Lebensmittel.
- Live-Bilanz pro Portion (kcal, Protein, KH, Fett) oben im Editor; alle Nährwerte aufklappbar.
- Fertiggewicht (optional): je 100 g und Portionsgewicht beziehen sich auf das gewogene fertige Gericht; Portionen bleiben gleich energiereich.
- Buchen in Portionen (Stepper, halbe Portionen) oder in Gramm vom fertigen Gericht, mit kcal-Vorschau.
- Rezept kopieren als Vorlage für Varianten.

## Startseite kompakt (1.29.0)
- Stationen als kleine Bildkacheln (2 Spalten, am Rechner 3): Titel, wichtigster Wert, Ausbaustufe (I–IV) und eine Schnellaktion (Lebensmittel, Training starten, +1.000 Schritte, +250 ml, Gewicht, Zur Karte).
- Antippen (am Rechner: Hover vergrößert leicht, Klick öffnet) vergrößert die Station über die volle Breite mit allen Eingaben; immer nur eine offen, schließen über das Symbol oben rechts.
- Rang als eine Zeile unter dem Helden (Name, EP, Fortschritt), Serien als kompakte Chips, Boss-Banner niedriger, Wochen-Feldzüge eingeklappt, „Rat des Lagers“ mit einem Hinweis und aufklappbarem Rest.

## Navigation und Begriffe (1.30.0)
- Untere Leiste: Heute, Ernährung, Training, Körper, **Held**, Statistik. „Held“ bündelt Charakter, Inventar, Aufträge, Arena und Markt; oben ein Zugang zur Weltkarte. Das Pokal-Symbol im Kopf entfällt.
- **Aufträge** (vorher „Feldzug“): die 3 gewählten Wochenaufgaben (+ Tagesauftrag). „Feldzug“ meint nur noch Regionen und Bosse; deren Übersicht liegt in der Weltkarte (Symbol „Regionen und Bosse“).
- **Ruhm** (Abzeichen, geheime Erfolge, Ehrenhalle, EP-Tabelle) liegt in den Statistiken (`#/stats?section=ruhm`).
- Alte Links `#/erfolge?tab=…` leiten weiter: ruhm → Statistiken, feldzug → Aufträge, alles andere (auch Arena-Teilen-Links mit `rivale=`) → Held.
- **Stufe** (1–99) = Kampfkraft: steigt oft, erhöht Angriff/Verteidigung/Leben und öffnet Regionen. **Rang** (10 Ränge) = Freischaltungen: neue Rüstungs-/Waffenklassen im Markt, Lagerausbau, +3 AP je Beförderung. Beides aus denselben EP; Erklärung über das Info-Symbol neben dem Rang. Lager-Stationen sprechen von „Ausbau I–IV“, damit „Stufe“ eindeutig bleibt.
- Kartentisch und Boss sind eine Kachel: aktueller Hauptstadt-Boss mit Lebenspunkten vor dem Kartentisch-Bild, AP und eroberte Regionen; Antippen öffnet die Weltkarte.
- Proviant (aufgeklappt) führt direkt zum Wochenplan (`#/nutrition?tab=plan`).

## Küchen-Rüstung (1.31.0)
- Drei Sets der Klasse **Küche**, nur verdienbar (kein Markt, keine Beute, nicht zerlegbar):
  - **Küchenjunge** (Set 36): erstes eigenes Rezept angelegt. Werte wie Stoff, Set-Bonus +5 % EP aus Ernährung.
  - **Koch** (Set 37): 5 eigene Rezepte angelegt **und** 10 Verwendungen. Werte wie Leder, +10 % EP aus Ernährung.
  - **Meisterkoch** (Set 38): 50 eigene Rezepte angelegt **und** 150 Verwendungen. Werte wie Boss (legendär), +20 % EP aus Ernährung und +20 % Denare.
- **Verwendung** = ein Tagebuch-Eintrag aus einem eigenen Rezept (`recipeId`). Je Tag und Mahlzeit zählt höchstens eine, je Tag höchstens 4 (Frühstück, Mittag, Abend, Snack). Zukünftige Tage zählen nicht.
- Gezählt wird aus den aktuellen Daten: angelegte Rezepte = Rezepte in der Datenbank (auch kopierte), Verwendungen = vorhandene Tagebuch-Einträge.
- Fortschritt steht unter Ernährung → Rezepte („Küchen-Rüstung x/3“) und bei gesperrten Teilen im Inventar.

## Figur auf dem Heldenblatt (1.31.1)
- Die Figur füllt die Mitte zwischen den Ausrüstungsplätzen (max. 260 px breit, vorher fest 128 px).
- Küchen-Kopfbedeckungen sitzen bis zur Stirn wie die übrigen Hüte (`--kopf-tiefer` in `scripts/armor/process_extra.py`).

## Schritte nachtragen (1.31.2)
- In der aufgeklappten Station „Wanderpfad“ ist die 7-Tage-Leiste antippbar: Tag wählen, Schritte eintragen oder +1.000. Standard ist heute; die Kachel zeigt immer heute.
- Nachgetragene Tage zählen wie sonst auch (Schrittziel, Aufträge, Serien), weil alles aus den gespeicherten Tagen berechnet wird. Das Schrittziel vergangener Tage ist das Grundziel ohne Set-Bonus.

## Schritte anrechnen (1.32.0)
- Der Aktivitätsfaktor enthält schon Alltagsbewegung. Basis nach Aktivitätsniveau (grob nach Tudor-Locke): sitzend 4.000, leicht aktiv 6.000, mäßig aktiv 8.500, sehr aktiv 11.000, extrem aktiv 13.500 Schritte. In den Einstellungen (Energie) als eigener Wert überschreibbar.
- Nur Schritte **über** der Basis zählen: Strecke = Zusatzschritte × Schrittlänge (41,5 % der Körpergröße); Energie = 0,5 kcal × kg Körpergewicht × km (netto über dem Ruheumsatz). Gewicht = letzte Messung bis zu dem Tag.
- Der Schritt-Posten läuft wie Training durch die Anrechnungsquote (Standard 50 %). „Training ist bereits im Aktivitätsfaktor enthalten“ kürzt nur Training, nicht die Schritte (die sind schon um die Basis bereinigt).
- Beispiel: 180 cm, 80 kg, leicht aktiv, 15.000 Schritte → +9.000 ≈ 6,7 km ≈ 269 kcal → 50 % = +135 kcal Tagesbudget.
- Abschaltbar („Schritte anrechnen“, Standard an). Wirkt auch auf Mahlzeitenziele und rückwirkend auf nachgetragene Tage.

## Effekte und Musik (1.33.0)
- **Alles synthetisch** im Browser (Web Audio), keine Audiodateien: Effekte aus Oszillatoren, gefiltertem Rauschen und metallischen Teiltönen; Musik generativ aus gezupfter Laute (Karplus-Strong), Blockflöte, Bordun und Rahmentrommel.
- **Effekte:** Truhe (Knarzen, Aufspringen, Münzen), Beute je Seltenheit (länger und heller bei Episch/Legendär), Kampf (Hieb, Treffer, getroffen werden), Sieg/Rückzug, Feiern, neue Aktionspunkte, Kauf im Markt, Schmiede (Amboss).
- **Musik:** „Lager“ (D-dorisch, 6/8, ruhig; Flötenmelodie wird je Durchlauf neu erfunden) auf Weltkarte und Held, „Kampf“ (D-phrygisch, 132 bpm, Trommeln) in Kampfszenen. Einstellung „Aus / Im Spiel / Überall“, Standard „Im Spiel“. Sanftes Überblenden; im Hintergrund pausiert.
- **Truhen-Szene:** Truhe fällt herab, ruckelt, Deckel springt auf (Licht, Funken, Münzen); Beute erscheint nacheinander mit Seltenheits-Glanz, danach Denare und Material. Antippen überspringt; „Animationen reduzieren“ zeigt sofort das Ergebnis.
- **Regeln:** Ton startet erst nach der ersten Berührung (Browser-Vorgabe). Stumm-Schalter in der Kopfleiste; Soundeffekte, Musik und Lautstärke in Einstellungen → App → Ton. Ein Begrenzer verhindert Übersteuern (Pegelprüfung: kein Effekt und keine Musik über 0,8 Spitze).

## Ton-Menü (1.33.1)
- Lautsprecher oben rechts (am Desktop in der Seitenleiste „Ton“) öffnet das Ton-Menü: „Alles stumm schalten“, Regler Gesamt (Standard 60 %), Musik (70 %), Effekte (80 %), Musik-Modus Aus/Im Spiel/Überall, Effekte an/aus, Probehören. Dasselbe Bedienfeld steht in Einstellungen → App → Ton.
- Pegel: Musik-Bus = Musik-Regler × 0,8; Effekt-Bus = Effekt-Regler × 1,25; beide hinter dem Gesamtregler und dem Begrenzer. Das Symbol zeigt durchgestrichen, wenn stumm oder alles aus ist.

## Musik je Bereich, Region und Boss (1.34.0)
- **Baukasten:** Jedes Stück = Grundton, Modus (dorisch, phrygisch, Hijaz, Doppelharmonisch …), Takt (6/8, 4/4, 3/4), Tempo, Akkordfolge, Melodie-Instrument (Flöte, Schalmei, Duduk, Glocke), Fläche (Bordun/Hörner) und Trommelstil (leise, Handtrommeln, Galopp, Marsch). Die Melodie wird jeden zweiten Durchlauf neu erfunden.
- **Held:** eigenes ruhiges Stück (F-Dur, 3/4, Harfe, Hörner, Glocke, keine Trommeln).
- **Weltkarte:** Stück der Region, in der der Held steht; beim Regionswechsel wird übergeblendet (Wege ohne Region behalten die letzte). Charakter nach Gelände, z. B. Dunkelwald (e-Moll, Harfe, ohne Trommeln), Sobeks Delta (Hijaz, Schalmei, Handtrommeln), Hunnensteppe (Galopp), Kaiserstadt (lydisch, Hörner, Marsch).
- **Kampf:** normale Gegner und Elite in der Tonart der Region; **jeder der 12 Bosse** hat ein eigenes Stück (Tonart, Tempo 100–160 bpm, Trommelmuster, Ostinato, Blech, Schalmei-Ruf, Chor-Fläche beim Endgegner).
- **Lautheit** je Stück angeglichen (Ziel-RMS 0,03 Erkundung, 0,055 Kampf), kein Stück übersteuert (offline gemessen).

## Online-Suche robuster (1.34.0)
- Suche zuerst über **Search-a-licious** (`search.openfoodfacts.org`, empfohlener Nachfolger). Antwortet sie nicht oder ohne Treffer, folgt die alte Suche `/cgi/search.pl`; bei Überlastung (503/keine Verbindung) ein zweiter Versuch nach 1,5 s. Erst danach erscheint ein Hinweis – mit „Erneut versuchen“.
- Hintergrund: Die alte Suche ist laut Open Food Facts nicht mehr empfohlen und liefert unter Last 503 ohne Freigabe-Header – der Browser meldet das als „keine Verbindung“.

## Rezept: Zutat per Barcode (1.34.0)
- Neben „Zutat suchen“ ein Barcode-Button: Kamera oder manuelle Eingabe. Bekanntes Produkt → sofort Zutat; unbekannt → eigenes Lebensmittel mit diesem Barcode anlegen, danach als Zutat übernommen.

## Obst am Tag (1.35.0)
- **Tagesziel** Obst-Portionen (Standard 1, einstellbar 1–5 in der Station „Obstkorb“).
- **Automatisch aus dem Tagebuch:** Grund-Lebensmittel Obst (Apfel, Banane, Birne, Orange, Mandarine, Kiwi, Trauben, Beeren, Ananas, Mango, Pfirsich, Pflaumen, Kirschen, Melone, Grapefruit) und Einträge mit Obst im Namen. Nicht als Obst zählen Saft, Schorle, Tee, Joghurt, Eis, Kuchen, Marmelade, Mus, Müsli u. Ä. – geprüft am Wortende („Erdbeereis“ nein, „Preiselbeeren“ ja).
- **Portionen:** ab 50 g eine Portion, darüber je ~120 g (gerundet). Rezepte zählen über ihren Namen (z. B. „Obstsalat“); sonst „Anderes Obst gegessen“.
- **Manuell:** „Anderes Obst gegessen“ zählt Portionen ohne Tagebuch-Eintrag (gespeichert im Tagesdatensatz `recovery.fruit`).
- **Spiel:** +5 EP je Tag mit erreichtem Ziel; Obst-Serie (Krankentage unterbrechen nicht); Abzeichen „Garten der Hesperiden“ (7/30/100 Tage); Wochenauftrag „Frucht der Felder“ (3–7 Tage, nach bisherigem Schnitt); Station „Obstkorb“ (Ausbau nach Obsttagen: 0/7/30/90).
- **Schnell buchen:** Apfel, Banane, Mandarine, Beeren als ein Stück bzw. eine Handvoll (vor 10 Uhr Frühstück, sonst Snack).

## Niederlagen, Tagesform, Boss-Etappen (1.36.0)
- **Tagesform:** Held und Gegner würfeln je Kampf eine Form von 0,85–1,15 (Angriff); Trefferstreuung 0,85–1,15; 10 % kritische Treffer (×1,5). Gegner/Elite: bis 12 Runden (vorher 8). Gegner sind härter: Trupps halten 4,2 Treffer aus (vorher 3,5) und treffen mit 15 % der Referenz-LP (vorher 12 %), Elite 6,2 Treffer (vorher 5,5) und 19 % (vorher 16 %).
  - Wirkung (Mittel über alle Regionen, Held mit 110/100/90/80/70 % der Referenzwerte): Trupps 100/100/89/35/1 %, Elite 90/46/6/0/0 %. Ausnahme Einstiegsregion (Arvernerhöhen): alte Werte (3,5/12 % und 5,5/16 %), damit der erste Kampf eines frischen Helden sitzt. Am Soll ist eine Elite ein offener Kampf; sicher wird er erst mit Vorsprung (Stufe, Ausrüstung, Schmiede, Kampfgeist).
- **Niederlage (Rückzug):** Trostpreis „Lehrgeld“ – ein Viertel der Denare und 1 Eisen (Elite: 1 Eisen + 1 Silber). **Kampf-Analyse:** Angriff, Verteidigung und Leben im Vergleich zum Soll der Region; bis zu 4 Tipps mit Sprungziel: heute trainieren (Kampfgeist +15 %), empfohlene Stufe, Waffe/Fäuste, leere Rüstungsplätze bzw. stärkeres Set, Schmiede (wenn Material für +1…+3 reicht), schwache Tagesform. Auch nach Belagerungen mit wenig Schaden (unter 60 % des Tageshöchstwerts).
- **Boss-Etappen:** Schaden an Bossen bleibt immer erhalten (kein Neustart). Zusätzlich Etappen bei 75 % und 40 % Rest-LP (Markierungen auf allen Boss-Leisten). Beim Unterschreiten: +(40 + 15 × Regionsnummer) Denare und 1 Silber (bei 40 %: + 1 Gold).

## Talentbaum, Fähigkeiten, Stufen bis 75 (1.37.0)
- **EP-Kurve:** EP für Stufe L = 28 × (L − 1)^1,8 (vorher 40 × (L − 1)²). Bei rund 180 EP am Tag: Stufe 10 nach gut einer Woche, Stufe 40 nach ~4 Monaten, Stufe 75 nach etwa einem Jahr. Höchststufe bleibt 99.
- **Regionen:** Mindeststufen 1, 7, 14, 20, 27, 33, 40, 46, 53, 59, 66, 72 (Kaiserstadt, Endboss bei ~73–75). Wer eine Region schon betreten hat, bleibt drin.
- **Grundwerte:** wachsen langsamer – Rechenstufe = 1 + 0,32 × (Stufe − 1) (Stufe 73 ≈ früher Stufe 24). Die Stärke kommt aus Talenten, Fähigkeiten und Ausrüstung.
- **Talentbaum:** Ursprung in der Mitte, sechs Richtungen (Krieger, Paladin, Magier, Hexenmeister, Assassine, Waldläufer) mit je 23 Knoten, dazu 18 Brückenknoten zwischen Nachbarn (Kreuzritter, Templer, Nekromant, Schattenklinge, Pirscher, Barbar) – 157 Knoten. Talentpunkte = Stufe + 1 (Stufe 75: 76 Punkte, gut die Hälfte des Baums). Lernen nur angrenzend; Fähigkeiten auf Tiefe 3/8/12 ab Stufe 1/15/35, Schlussstein auf Tiefe 16 ab Stufe 55.
  - Kleine Knoten je Klasse: Krieger +2 % Angriff/+2 % Leben; Paladin +2,5 % Verteidigung/+2 % Leben/+1 % Angriff; Magier +4 % Fähigkeitsschaden/+1 % Angriff; Hexenmeister +1 % Lebensraub/+3 % Fähigkeitsschaden/+1,5 % Leben; Assassine +1 % Angriff/+1 % Krit-Chance/+4 % Krit-Schaden; Waldläufer +2 % Angriff/+1 % Ausweichen/+0,5 % Krit-Chance. Brücken: Mittel beider Nachbarn. Je Klasse drei große Talente.
  - **Kampfklasse:** stärkste Richtung (ab 3 Punkten); ist der Nachbar mit ≥ 6 Punkten mindestens 60 % so stark, entsteht die Mischklasse. Sonst „Abenteurer“. Die Trainingsklasse (Legionär …) bleibt unverändert.
  - **Neu verteilen:** erstes Mal kostenlos, danach 10 Denare je gelerntem Knoten.
- **Fähigkeiten:** 3 Plätze, ab Stufe 50 vier. Ausgerüstete Fähigkeiten lösen automatisch aus (bei Gleichstand die obere zuerst), Fähigkeitsschaden-Boni wirken auf sie. Werte stehen im Baum (z. B. Feuerball jede 3. Runde 170 % ohne Verteidigung, Giftklinge 30 % Angriff je Stapel und Runde). Schlusssteine sind immer aktiv.
- **Kampf:** Gegner/Elite bis 20 Runden. Krit-Chance 10 % + Talente, Krit-Faktor 1,5 + Krit-Schaden; Ausweichen höchstens 50 %.
- **Gegner-Soll:** Referenz-Held = Mindeststufe + 1, übliche Ausrüstung und typischer Talentbonus (Mittel der sechs reinen Wege, nur Angriff/Verteidigung/Leben). Weil Fähigkeiten dazukommen, wachsen Gegner mit: Leben × (1 + 0,034 × (Stufe − 1)), Angriff × (1 + 0,011 × (Stufe − 1)).
  - Wirkung (typischer Ausbau mit Fähigkeiten, Mittel der Klassen): Elite am Soll 45–80 % je Region, Trupps ≥ 95 %; ohne Talentbaum gegen Elite unter 10 %. Bosse brauchen weiter ~5–6 Belagerungstage.
- **Kampf-Analyse:** neue Tipps „Talentpunkte frei“ und „Fähigkeitsplatz leer“ (führen zum Talentbaum).

## Kampf in Sekunden, Schadensarten, Eigenschaften, Rezepte (1.38.0)
- **Zeitachse:** Kämpfe laufen in Sekunden (Trupp/Elite bis 60 s, Belagerung 22 s). Aller Schaden ×0,4 (Kampftempo), dadurch dauern Kämpfe 12–20 s und Abklingzeiten greifen mehrmals.
  - **Waffentempo:** Sekunden zwischen zwei Angriffen: Dolch 1,0 · Kampffäuste 1,1 · Säbel 1,3 · Schwert 1,4 · Beil 1,5 · Streitkolben 1,6 · Bogen 1,7 · Stangenwaffe 1,9 · Streitaxt 2,1 · Kriegshammer 2,3 · ohne Waffe 1,2; Boss-Waffen je Motiv.
  - Schaden je Treffer = Angriff × Tempo/1,5, der Schaden pro Sekunde bleibt also gleich. Schnelle Waffen treffen öfter und lösen dadurch mehr Krits, Gift und Lebensraub aus. „Angriffstempo“ verkürzt den Abstand.
- **Schadensarten:**
  - **Physisch:** gemindert um 0,5 × Verteidigung / Angriff, mindestens 25 % kommen durch.
  - **Magisch:** gemindert um die Magieresistenz.
  - **Gift:** wirkt gegen die halbe Magieresistenz.
  - **Gegner:** Zauberkundige (Magier, Priester, Schamanen, Geister, Kultisten) treffen magisch (Angriff ×0,85) und haben 45 % Resistenz. Tiere und Trolle haben 10 %, Bosse 35 %, alle übrigen 30 %. Angriffsabstand: Trupp 1,5 s, Elite 1,6 s, Boss 1,8 s.
- **Fähigkeiten:** Abklingzeiten in Sekunden, z. B. Feuerball alle 3,5 s, Wuchtschlag alle 4,5 s, Frostnova ab 1,5 s alle 6 s. Nach einer Fähigkeit folgt der nächste Waffenangriff 0,4 s später, zwei Fähigkeiten feuern nie im selben Augenblick. „Abklingzeit −x %“ verkürzt alle Abklingzeiten.
- **Reaktionen** (je Klasse eine, Tiefe 6, ab Stufe 10, belegen einen Platz) lösen auf eine Bedingung aus, je Reaktion höchstens einmal pro Sekunde:
  - Nachsetzen: nach einer physischen Fähigkeit 100 %
  - Richturteil: bei Betäubung/Erstarren 180 % magisch
  - Kettenblitz: nach magischem Krit 120 % magisch
  - Fluchbrand: Treffer gegen verfluchten Gegner 40 % magisch
  - Toxische Explosion: bei 3 Giftstapeln den gesamten restlichen Giftschaden ×1,5 sofort, das Gift ist danach verbraucht
  - Doppelschuss: nach Krit 90 %
- **Feste Werte je Teil** (Schmiede +6 % je Stufe):
  - Rüstung: Verteidigung + Leben (2 × Verteidigung)
  - Waffe: Schaden + Tempo
  - Schild: Verteidigung + Leben (= Verteidigung)
  - Foliant: Angriff + Verteidigung
- **Variable Eigenschaft je Teil** (ab Werk fest je Teil): Angriff, Leben, Krit-Chance, Krit-Schaden, Angriffstempo, Magieresistenz, Lebensraub, Fähigkeitsschaden, Abklingzeit oder Ausweichen.
  - Höhe = (Grundwert + je Güte) × 0,8–1,2. Güte 0–3: Stoff 0, Leder/Küche 1, Schwer 2, Boss 3; Waffen Qualität/3.
  - Beispiele: Krit-Chance 1,5 + 1 je Güte, Angriff 3 + 2, Magieresistenz 4 + 3 (in %).
- **Rezepte:** 10 Stück, eins je Eigenschaft. Einmal gefunden, bleiben sie dauerhaft gelernt.
  - Chance: Trupp 3 %, Elite 15 %, Truhe 20 %, Boss 70 %. Solange noch keins gefunden ist: Elite/Truhe/Boss mindestens 50 %, Trupp 10 %. Nichts doppelt.
  - **Umschmieden** setzt die variable Eigenschaft auf die des Rezepts und würfelt die Höhe neu. Kosten nach Güte: 3 Eisen / 3 Eisen + 1 Silber / 2 Silber + 1 Gold / 3 Gold.
- **Gegner-Soll:** Der Referenz-Held trägt typische Eigenschaften (Mittel aller Eigenschaften, 7 Teile). Das Gegner-Leben je Region ist so bemessen, dass ein typischer Ausbau mit Fähigkeiten eine Elite in rund 60 % der Kämpfe schlägt (Stützstellen in `SKILL_EDGE`). Bosse brauchen weiter ~5 Belagerungstage.

## Ausrüstungswerte überarbeitet, Zweihand-Bonus (1.39.0)
- **Rüstungs-Güte:** Alle Sets liegen auf einer gemeinsamen Skala, die Werte wachsen dadurch gleichmäßig statt in Klassensprüngen (vorher Stoff 2 → Leder 4 → Schwer 7 → Boss 10, innerhalb einer Klasse alle gleich).
  - Stoff I–X = Güte 0–9, Leder 7–16, Schwer 14–23. Boss-Sets nach der Region ihres Bosses (Region × 2 + 5), Küche nach Vorbild.
  - **Verteidigung je Teil** = (2 + 0,33 × Güte) × Platzgewicht (Brust 1,6, Beine 1,2, Kopf 1, Hände/Füße 0,8). Pro Stufe +17 % oder weniger.
- **Zweiter fester Rüstungswert je Klasse:**
  - Stoff: Magieresistenz (0,6 + 0,08 × Güte) % × Gewicht
  - Leder: Ausweichen (0,25 + 0,03 × Güte) % × Gewicht
  - Schwer, Küche: Leben (2 × Verteidigung)
  - **Boss: Mischrüstung** aus 50 % Leben (= Verteidigung) und 50 % eines eigenen Werts je Set: Großkönig Magieresistenz, Löwenkönig Krit-Schaden, Pharao Fähigkeitsschaden, Numider Ausweichen, Usurpator Lebensraub, Grenzwächter Blocken. Volle Werte je Gewicht: Magieresistenz 0,6 + 0,08 g %, Ausweichen 0,25 + 0,03 g %, Krit-Schaden 1,2 + 0,12 g %, Fähigkeitsschaden 1 + 0,1 g %, Lebensraub 0,2 + 0,02 g %, Blocken 0,4 + 0,04 g % (g = Güte).
- **Grundleben des Helden:** 80 + 10 je Rechenstufe (vorher 60), als Ausgleich für Stoff und Leder.
- **Waffenschaden** = (8 + 1,6 × Qualität) × Faktor der Art (vorher 5 + 2,2 × Qualität): Stufe I → II +20 %, danach weniger.
- **Art-Eigenschaft je Waffe** (wächst mit der Qualität q):

  | Waffe | Eigenschaft | Wert |
  |---|---|---|
  | Schwert | Krit-Schaden | 8 + 1,5q % |
  | Dolch | Krit-Chance | 3 + 0,4q % |
  | Beil | Panzerbrechen | 8 + q % |
  | Streitkolben | Betäubungschance | 4 + 0,4q % |
  | Säbel | Lebensraub | 1,5 + 0,2q % |
  | Kampffäuste | Angriffstempo | 8 + 0,8q % |
  | Bogen | Krit-Chance | 5 + 0,6q % |
  | Streitaxt | Panzerbrechen | 16 + 1,6q % |
  | Kriegshammer | Betäubungschance | 9 + 0,7q % |
  | Stangenwaffe | Ausweichen | 4 + 0,4q % |
  | Schild | Verteidigung + Blockchance | 8 + 0,8q % |
  | Foliant | Fähigkeitsschaden + Magieresistenz | 10 + 1,5q % / 4 + 0,6q % |

  Boss-Waffen haben je Motiv eine eigene, stärkere Eigenschaft. Die Schmiede steigert auch diese Werte (+6 % je Stufe).
- **Neue Kampfwerte:**
  - Panzerbrechen ignoriert diesen Anteil der Gegner-Verteidigung.
  - Betäubungschance: Ein Waffentreffer betäubt 0,8 s (löst auch Richturteil aus).
  - Blockchance: Ein geblockter Treffer verliert 60 %.
- **Zweihänder** als Ausgleich für die fehlende Nebenhand:
  - Schaden ×1,33–1,53 (Boss ×1,65–1,7)
  - kräftigere Art-Eigenschaft
  - fester Zweihand-Bonus +15 % Fähigkeitsschaden
  - **zwei variable Eigenschaften**, nie dieselbe doppelt, einzeln umschmiedbar
  - Wirkung (typischer Ausbau, Elite am Soll): Schwert + Schild ~60 %, Stangenwaffe/Kampffäuste ~70–80 %. Dafür fehlen Schild-Verteidigung und Blocken.
- Das Gegner-Soll rechnet mit der üblichen Ausrüstung der Region auf derselben Skala (Schwert + Schild, Rüstung an der unteren Kante des Beutefensters). Die Stützstellen `SKILL_EDGE` sind neu bemessen (Elite am Soll ~60 %).
- **AP für den ersten Eintrag des Tages:** Sobald an einem Tag irgendetwas eingetragen ist, gibt es sofort 2 AP, einmal pro Tag. Das gilt für Essen, Wasser, Training, Ausdauer, Gewicht/Maße, Schlaf/Erholung oder Schritte. Ersetzt „Tag protokolliert“ (1 AP, nur Essen).
- **Belagerung – Checkpoints:**
  - **Held fällt:** Der Boss erholt sich bis zum nächsten Checkpoint über seinem Restleben (40 %, 75 %, sonst voll). Die Etappen sichern den Fortschritt.
  - **Rückzug:** Mitten im Kampf möglich. Die AP gibt es ganz zurück, der Boss erholt sich ebenso bis zum nächsten Checkpoint über dem Stand beim Rückzug.
    - Etappen, die vor dem Rückzug erreicht wurden, behalten ihre Belohnung. Alle anderen Belohnungen dieses Angriffs entfallen.
    - Der Tagesangriff ist wieder frei, man kann z. B. erst trainieren und dann neu angreifen.
    - Bei einem Angriff, der den Boss erlegt, und nur am selben Tag nicht möglich.
  - Mit dem typischen Ausbau fällt der Held in 10–25 % der Belagerungen.

## Kompanie, Werkstatt, Expeditionen (1.40.0)
- **Kompanie-Stufe 1–10:**
  - Söldner-Plätze: 3 + ⌊(Stufe − 1) × 5/9⌋, also 3 → 8.
  - Gleichzeitige Expeditionen: 1, ab Stufe 4 zwei, ab Stufe 8 drei.
  - Ausbau auf die nächste Stufe: 120 × Stufe Denare + Material: Eisen Stufe + 1, ab Stufe 2 Silber ⌊Stufe/2⌋, ab Stufe 4 Gold ⌊Stufe/4⌋.
- **Söldner** (Taverne): Anwerben kostet 50 + 40 × Anzahl Söldner Denare. Entlassen ist kostenlos, geliehene Teile kommen zurück.
  - Rollen:
    - Legionär: Stärke ×1,3
    - Späher: +50 % Fundchance je Späher
    - Träger: +30 % Material und Denare je Träger
    - Feldscher: halbiert das Verletzungsrisiko je Feldscher
  - Stufe 1–20 über Erfahrung (30 × (Stufe − 1)² EP).
  - Grundwerte: Angriff 6 + 2 × Stufe, Verteidigung 1 + Stufe, Leben 70 + 15 × Stufe.
- **Ausrüstung leihen:** Waffe, Kopf und Brust aus dem eigenen Inventar. Feste Werte zählen ×1,5.
  - Teile, die der Held trägt, kann man nicht verleihen.
  - Verliehene Teile kann der Held nicht anlegen und nicht zerlegen.
- **Stärke** = Angriff × 2 + Verteidigung × 1,5 + Leben/5.
- **Soll einer Region** = 1,6 × Stärke des Referenz-Helden.
- **Expedition** in jede bekannte Region (betreten oder erobert, mindestens die erste): 4 h / 8 h / 12 h für 3 / 4 / 5 AP, mit 1–5 bereiten Söldnern.
  - Güte q = Trupp-Stärke / Soll, begrenzt auf 0,2–1,8. Anzeige: leicht ≥ 1,3, machbar ≥ 1, riskant ≥ 0,7.
  - Beute je 4 h (Region r, Träger-Faktor t, Späher-Faktor s, alle Werte ±20 %):
    - Denare (15 + 12r) × q × t
    - Eisen (1,5 + 0,3r) × q × t; Silber ab r ≥ 2; Gold ab r ≥ 5
    - Ausrüstung mit 22 % × q × s
    - Rezept mit 6 % × q × s
  - Erfahrung: 25 × q je 4 h.
  - Unter dem Soll: Verletzung mit (1 − q) × 50 % je Söldner. Feldscher halbieren das Risiko. Verletzte setzen 24 h aus.
  - Abholen, sobald der Trupp zurück ist; die Startseite zeigt einen Hinweis.
- **Werkstatt:** Je Gerät höchstens 2 auf Vorrat. Geräte werden bei der Belagerung gewählt und verbraucht; bei einem Rückzug kommen sie zurück.

  | Gerät | Kosten | ab Kompanie-Stufe | Wirkung |
  |---|---|---|---|
  | Rammbock | 4 AP + 2 Eisen | 1 | Schaden ×1,25 |
  | Katapult | 6 AP + 2 Silber | 2 | Tageslimit 35 % statt 25 % |
  | Belagerungsturm | 8 AP + 1 Gold | 3 | Startschild 30 % des Lebens |

## Mehr Aktionspunkte (1.41.0)
- **Speicher:** höchstens 20 AP statt 15.
- **Neue Tages-AP**, zusätzlich zu den 2 AP für den ersten Eintrag:
  - Frühstück, Mittag und Abendessen eingetragen: +2. Snacks zählen nicht als Hauptmahlzeit.
  - Proteinziel erreicht (≥ 90 %): +1
  - Trinkziel erreicht: +1
  - Perfekter Tag (alle Mahlzeiten getroffen): +1
  - Schlaf/Erholung eingetragen: +1
- **Körpervermessung:** Gewicht und Körperfett am selben Tag bringen +5 AP.
  - Danach gibt es frühestens 14 Tage später wieder AP für eine Vermessung.
  - Die Messmaske und die AP-Hilfe der Karte zeigen, ab wann wieder AP fällig sind.
- Die Regeln gelten rückwirkend ab Start der Weltkarte. Weil der Speicher pro Tag gedeckelt ist, wächst der Stand dadurch höchstens bis zur Obergrenze.

## Talentbaum 2.0, Prüfungen auf der Karte (1.42.0)
- **Talentpunkte** = Stufe + 1 + 2 je eroberter Hauptstadt + 1 je bestandener Prüfung. Die Kopfzeile zeigt alle drei Quellen und wie viele Punkte vergeben sind.
- **Mehrstufige Knoten:** Gespeichert wird je Punkt eine Knoten-ID; ein Knoten mit 3 Rängen steht also dreimal in der Liste.
  - Weitere Ränge setzen voraus, dass der Knoten selbst gelernt ist.
  - Ränge lassen sich aus der Planung einzeln zurücknehmen.
  - **Meisterschaften** (neu, 2 je Klasse, bis 5 Punkte) liegen neben dem Weg. Die erste hängt am ersten Talent und ist ab Stufe 1 erreichbar, die zweite liegt tief im Zweig und ist ab Stufe 15 erreichbar. Die Werte je Punkt addieren sich.

    | Klasse | Meisterschaft 1 (je Punkt) | Meisterschaft 2 (je Punkt) |
    |---|---|---|
    | Krieger | Waffenmeister: Angriff +2 % | Zähigkeit: Leben +3 % |
    | Paladin | Schildwall: Verteidigung +2,5 %, Block +0,6 % | Glaubensschild: Magieresistenz +2 %, Leben +1 % |
    | Magier | Arkane Meisterschaft: Fähigkeitsschaden +4 % | Zeitfluss: Abklingzeit −1,5 %, Fähigkeitsschaden +1 % |
    | Hexenmeister | Blutpakt: Lebensraub +0,6 %, Leben +1 % | Seelenhunger: Fähigkeitsschaden +2,5 %, Lebensraub +0,3 % |
    | Assassine | Messerkunst: Krit-Schaden +4 %, Angriff +0,5 % | Schattenkunst: Krit-Chance +0,8 %, Ausweichen +0,4 % |
    | Waldläufer | Schnelle Sehne: Tempo +1,2 %, Angriff +0,5 % | Falkenauge: Krit-Chance +0,6 %, Angriff +1 % |

  - **Fähigkeiten mit Schaden** gehen bis Rang 3: +20 % Schaden dieser Fähigkeit je weiterem Rang. Das gilt für Treffer, Seelenfeuer, Heiliges Licht und die Toxische Explosion. Reine Wirkungen ohne eigenen Schaden haben nur einen Rang: Kriegsschrei, Göttlicher Schild, Fluch, Giftklinge, Schattenschritt, Fallensteller.
- Das Gegner-Soll (Referenz-Held) bleibt beim typischen Weg ohne Bonuspunkte. Bonuspunkte, Meisterschaften und Ränge sind also echter Vorsprung.
- **Weg planen:** Tippt man einen entfernten Knoten an, sucht der Baum den kürzesten Weg über freie Knoten. Knoten über der Heldenstufe sperren den Weg. Reichen die Punkte, kommt der ganze Weg in die Planung.
- **Darstellung im Baum:**
  - farbige Klassenfelder
  - Ringe für „ab Stufe 15 / 35 / 55“
  - Namen der großen Knoten beim Hineinzoomen
  - Rang-Punkte unter Fähigkeiten und „x/5“ in Meisterschaften
  - Wegvorschau hellblau gestrichelt
  - Sprung zu jeder Klasse über die Leiste mit den investierten Punkten
  - Legende unter dem Baum
- **Prüfungen:** 24 feste Schreine, je zwei pro Region: am Dorf oder Lager (h) und am Kreuzweg (d). Acht Arten, jede dreimal, reihum verteilt:

  | Prüfung | Bedingung |
  |---|---|
  | Schrein der Ausdauer | 3 Einheiten (Kraft oder ≥ 20 min Ausdauer) in 7 Tagen |
  | Heilige Quelle | Trinkziel an 5 von 7 Tagen |
  | Pilgerpfad | Schrittziel an 4 von 7 Tagen |
  | Festtafel der Legion | Proteinziel an 4 von 7 Tagen |
  | Waage der Wahrheit | Gewicht + Körperfett in 14 Tagen |
  | Altar des Morgenrots | Training vor 9 Uhr in 7 Tagen |
  | Hain der Ruhe | Schlaf an 5 von 7 Tagen |
  | Halle der Lehre | Eine nie gemachte Übung in 14 Tagen |

  - Ablegen nur vor Ort, wenn die Bedingung erfüllt ist, für 2 AP. Belohnung: +1 Talentpunkt und 30 Denare, einmal je Schrein.
  - Auf der Karte trägt der Ort ein Abzeichen (pulsierend offen, golden mit ✓ bestanden).
  - Im Talent-Reiter listet eine Übersicht die Schreine der betretenen Regionen mit Stand.

## Teleport-Schreine (1.43.0)
- **Standorte:** In der Heimatstadt (Aurelia) und im Feldlager (b) jeder Region steht ein Teleport-Schrein, insgesamt 13.
- **Aktivieren:** Ein Schrein wird aktiv, sobald der Held einmal dort war, zu Fuß oder über eine Region, die beim Start schon erobert übernommen wurde.
- **Teleport:** Von jedem Ort der Karte zu jedem aktivierten Schrein für **2 AP**, egal wie weit.
  - Die Regionssperre gilt weiter: Eine Region muss betreten werden dürfen.
  - Laufende Belagerungen bleiben unberührt.
- **Bedienung:** Das Wirbel-Symbol oben listet alle bekannten Schreine. Antippen eines Schreins auf der Karte zeigt ebenfalls „Teleportieren · 2 AP“.
- **Karte:** Ein blaues Abzeichen markiert die Schreine, grau solange sie noch nicht aktiv sind.
- Log-Ereignis `teleport` mit `from`, `node`, `ap`.
