# Grimix – Umsetzungskonzept für Agent

Dec 18, 2026 · @Sebastian

> **Hinweis:** Dieses Dokument ist das ursprüngliche, verbindliche Konzept und bleibt bewusst unverändert. Wo die Umsetzung davon abweicht oder offene Fragen entschieden wurden (z. B. Schrift Geist statt System-Schrift, `404 expired`, zusätzliche Events `grimix-request`/`grimix-speedrun`/`grimix-state`, `useAlternative()`), steht das in [`DECISIONS.md`](DECISIONS.md). Installation, Konfiguration und Betrieb beschreibt das [README](../README.md).

## Vision & Positionierung

Grimix ist ein verspielter Tech-Showcase: ein Captcha, bei dem man eine Geste oder Grimasse in die Kamera macht, und eine kleine KI erkennt sie live im Browser, auch auf dem Handy. Grimix ist ausdrücklich kein produktiver Bot-Schutz und kein Ersatz für reCAPTCHA, hCaptcha oder Turnstile.

Die Kernaussage der Demo: **So könnten Captchas mit heutiger On-Device-KI aussehen.** Effiziente Modelle (Google MediaPipe Tasks Vision) laufen in Echtzeit auf normaler Handy-Hardware, und kein einziges Videobild verlässt das Gerät.

**Zielgruppe:** Entwickler, Recruiter und Tech-Interessierte, die die Live-Demo auf der Landingpage ausprobieren. Das Projekt ist ein Portfolio-Stück von Sebastian (GitHub: PsydoV2).

**Erfolgskriterien:**

- Die Demo funktioniert auf einem Mittelklasse-Smartphone mit Frontkamera flüssig (Ziel: ≥ 20 FPS Erkennung).
- Jemand ohne Vorwissen löst eine Challenge in unter 10 Sekunden.
- Die Seite zeigt live, was technisch passiert (Mesh-Overlay, FPS, Inferenzzeit, „0 Bytes Video gesendet“).
- README und Landingpage sagen klar und mit Humor, warum das (noch) kein echter Bot-Schutz ist.

## Scope nach MoSCoW

Die erste Version steht, sobald alle Must-Punkte laufen. Should und Could kommen danach, Won’t ist bewusst ausgeschlossen.

| Priorität | Feature | Hinweis |
| --- | --- | --- |
| Must | Gesten- und Grimassen-Erkennung im Browser (MediaPipe, lokal) | Kritischer Pfad, wird zuerst gebaut |
| Must | Web Component `<grimix-captcha>` mit Shadow DOM | Framework-agnostisch |
| Must | Challenge-Flow mit Halte-Timer und Zweier-Sequenzen | Siehe Challenge-Katalog |
| Must | Backend: `/challenge`, `/complete`, `/verify`, `/health` | Express, In-Memory-Store |
| Must | Formular-Integration und Events (`grimix-verified`, `grimix-error`, `grimix-fallback`) |  |
| Must | Landingpage mit Live-Demo (Next.js Static Export) | Mobile-first |
| Must | Modelle und WASM selbst gehostet, Lazy Loading | Kein Google-CDN zur Laufzeit |
| Must | Live-Stats-Panel und Debug-Mesh-Overlay | Der eigentliche Showcase |
| Should | Speedrun-Modus mit lokaler Bestenliste | Nur localStorage |
| Should | Witzige Fail- und Erfolgstexte | Deutsch und Englisch |
| Should | Dockerfile und `docker-compose.yml` fürs Backend | Multi-Stage, Node Alpine |
| Should | Abschnitt „Security & Limitations“ auf Landingpage und im README | Ehrlich, mit Humor |
| Could | Bypass-Demo-Skript gegen das eigene Backend | Zeigt die Sicherheitsgrenze |
| Could | CI (Lint, Tests, Build) per GitHub Actions |  |
| Could | Redis-Store für mehrere Instanzen | Nur wenn nötig |
| Won’t | npm-Publishing und ghcr-Image-Release | Macht Sebastian später selbst (ghcr inzwischen per GitHub Actions umgesetzt, siehe `docs/DECISIONS.md`) |
| Won’t | Proof-of-Work, Risikoanalyse, echter Bot-Schutz | Außerhalb des Showcase-Zwecks |
| Won’t | Speicherung oder Übertragung von Bildern, Videos oder Landmarks | Privacy-Kernversprechen |
| Won’t | Analytics oder Tracking |  |

## Architektur & Tech-Stack

Grimix trennt die Erkennung im Browser von der Token-Logik auf dem Server. Der Browser erkennt die Geste lokal, der Server stellt Challenges aus und gibt Einmal-Tokens heraus. Das Website-Backend prüft das Token serverseitig mit einem Secret.

*Diagram: Bilder bleiben im Browser, der Server sieht nur IDs und Tokens (Datenfluss · Browser, Grimix-Backend, Website-Backend)*

Die Kamera speist nur die lokale Erkennung. An die Server gehen ausschließlich Challenge-IDs, Schritt-IDs, Haltezeiten und Tokens.

| Bereich | Technologie | Begründung |
| --- | --- | --- |
| Monorepo | pnpm Workspaces | Ein Repo für Widget, Server, Landingpage und Shared Types |
| Sprache | TypeScript, `strict: true` | Gemeinsame Typen zwischen allen Paketen |
| Erkennung | `@mediapipe/tasks-vision` (FaceLandmarker, GestureRecognizer) | Läuft per WASM und WebGL auf dem Gerät |
| Widget-Build | Vite im Library-Modus (ESM und IIFE) | Einbindung per npm oder `<script>` |
| Backend | Node.js (aktuelle LTS), Express, `zod`, `helmet`, `cors`, `express-rate-limit` | Klein, bekannt, gut testbar |
| Landingpage | Next.js App Router mit `output: 'export'` | Statisch, läuft hinter jedem Webserver oder PM2 |
| Styling | CSS Custom Properties, kein UI-Framework | Clean und minimalistisch, auch im Shadow DOM nutzbar |
| Tests | Vitest, Supertest, Playwright mit Fake-Kamera | Siehe Teststrategie |
| Qualität | ESLint, Prettier |  |
| Container | Docker Multi-Stage auf `node:<LTS>-alpine` | Should, nur fürs Backend |

Versionen: Der Agent nimmt jeweils die aktuelle stabile Version und prüft beim Setup die offizielle Doku, besonders bei MediaPipe (API-Namen und Modell-URLs ändern sich gelegentlich).

## Repo-Struktur (Monorepo)

Das Paket `packages/shared` ist der Vertrag zwischen allen anderen Paketen und entsteht als Erstes. Subagents ändern es nur nach Absprache mit dem Orchestrator.

```text
grimix/
├── package.json              # Root-Scripts: dev, build, test, lint
├── pnpm-workspace.yaml
├── tsconfig.base.json
├── README.md                 # Pitch, Quickstart, Security & Limitations
├── docs/
│   ├── CONCEPT.md            # Dieses Dokument
│   └── calibration.md        # Gemessene Schwellenwerte und Geräte
├── packages/
│   ├── shared/               # @grimix/shared: Typen, Challenge-IDs, API-Schemas (zod)
│   │   └── src/
│   │       ├── challenges.ts     # ChallengeId-Union + Anzeige-Texte
│   │       ├── api.ts            # Request-/Response-Schemas
│   │       └── index.ts
│   ├── vision/               # @grimix/vision: reine Erkennungslogik, ohne UI
│   │   └── src/
│   │       ├── loader.ts         # Lazy Loading von WASM und Modellen, GPU/CPU-Fallback
│   │       ├── detectors.ts      # Frame -> Rohsignale (Blendshapes, Gesten)
│   │       ├── rules.ts          # Rohsignale -> "Pose erfüllt ja/nein" pro Challenge
│   │       ├── sequencer.ts      # Halte-Timer, Hysterese, Sequenzen (reine Funktionen)
│   │       └── stats.ts          # FPS, Inferenzzeit, geladene Modellgröße
│   ├── widget/               # @grimix/widget: Web Component <grimix-captcha>
│   │   └── src/
│   │       ├── grimix-captcha.ts # Custom Element, Shadow DOM, Form-Integration, Events
│   │       ├── ui/               # Zustände, Fortschrittsring, Texte
│   │       ├── overlay.ts        # Debug-Mesh auf <canvas>
│   │       └── i18n.ts           # de / en
│   └── server/               # @grimix/server: Express-App + Standalone-Entrypoint
│       ├── src/
│       │   ├── app.ts            # createApp(config) -> Express-App (testbar)
│       │   ├── router.ts         # /challenge, /complete, /verify, /health
│       │   ├── store.ts          # Store-Interface + In-Memory-Implementierung mit TTL
│       │   ├── config.ts         # Env-Variablen per zod validiert
│       │   └── server.ts         # Startet die App (Docker, PM2, lokal)
│       ├── Dockerfile
│       └── docker-compose.yml
├── apps/
│   └── web/                  # Landingpage + Live-Demo (Next.js Static Export)
│       ├── src/app/              # layout.tsx, page.tsx, globals.css
│       ├── src/components/       # GrimixDemo.tsx, StatsPanel.tsx, Speedrun.tsx
│       └── public/
│           ├── models/           # face_landmarker.task, gesture_recognizer.task
│           └── mediapipe/wasm/   # aus node_modules kopiert (Build-Script)
└── tools/
    └── bypass-demo/          # Could: Skript, das das eigene Backend austrickst
```

Die Trennung von `vision` und `widget` ist Absicht: Die Erkennungslogik lässt sich so ohne Browser-UI mit aufgezeichneten Daten testen.

## Schnittstellen-Verträge: API, Widget, Shared Types

Diese Verträge stehen fest, bevor parallel gearbeitet wird. So können Backend, Vision und Widget gleichzeitig entstehen, ohne sich gegenseitig zu blockieren.

### Shared Types (`packages/shared`)

```ts
export type FaceChallengeId =
  | 'smile' | 'blink_left' | 'blink_right' | 'brows_up' | 'mouth_open';
export type HandChallengeId =
  | 'thumb_up' | 'victory' | 'open_palm' | 'closed_fist' | 'i_love_you' | 'pointing_up';
export type ChallengeId = FaceChallengeId | HandChallengeId;

export interface ChallengeResponse {
  challengeId: string;          // UUID v4
  steps: ChallengeId[];         // 1 oder 2 Schritte
  holdMs: number;               // wie lange jede Pose gehalten werden muss (Standard 1000)
  expiresAt: string;            // ISO 8601
}

export interface CompleteRequest {
  challengeId: string;
  steps: { id: ChallengeId; heldMs: number; completedAtMs: number }[];
  clientStats?: { fps: number; inferenceMs: number; delegate: 'GPU' | 'CPU' };
}

export interface CompleteResponse { token: string; expiresAt: string }

export type VerifyResponse =
  | { success: true; steps: ChallengeId[]; solvedAt: string }
  | { success: false; reason: 'invalid' | 'expired' | 'used' };

export interface ApiError { error: { code: string; message: string } }
```

Alle Request-Bodies bekommen zusätzlich ein `zod`-Schema in `api.ts`. Server und Widget validieren gegen dieselben Schemas.

### REST-API (`packages/server`, Basis-Pfad `/api`)

| Endpoint | Aufrufer | Verhalten | Fehler |
| --- | --- | --- | --- |
| `POST /api/challenge` | Widget | Erzeugt UUID, wählt 1–2 zufällige Schritte, speichert mit TTL. Antwort: `ChallengeResponse` (201). | 429 |
| `POST /api/complete` | Widget | Prüft: existiert, nicht abgelaufen, nicht benutzt, Schritte stimmen mit der Challenge überein, `heldMs ≥ holdMs`, Gesamtzeit ≥ `MIN_SOLVE_MS`. Löscht die Challenge und gibt ein Einmal-Token aus. Antwort: `CompleteResponse`. | 400, 404, 409, 422, 429 |
| `POST /api/verify` | Website-Backend | Header `Authorization: Bearer <GRIMIX_SECRET>`. Prüft das Token und löscht es sofort. Antwort: immer 200 mit `VerifyResponse`. | 401 bei falschem Secret |
| `GET /health` | Monitoring, Docker | `{ status: 'ok', uptimeS, version }` |  |

Regeln für den Server:

- **Token:** 32 zufällige Bytes aus `crypto.randomBytes`, base64url-kodiert. Kein JWT, weil der Server für die Einmal-Prüfung ohnehin Zustand speichert.
- **Secret-Vergleich** mit `crypto.timingSafeEqual`.
- **Store-Interface** (`get`, `set` mit TTL, `delete`, `take` = lesen und löschen in einem Schritt), damit Redis später ohne Umbau passt. Abgelaufene Einträge räumt ein Intervall auf.
- **Fehlerformat** immer `ApiError`. Keine Stacktraces in Antworten.
- **Nur eine Instanz** mit In-Memory-Store. PM2 im Cluster-Modus ist ohne Redis nicht unterstützt; das steht im README.

Konfiguration per Umgebungsvariablen, beim Start mit `zod` geprüft (fehlendes Secret = Start bricht ab):

| Variable | Standard | Bedeutung |
| --- | --- | --- |
| `PORT` | `3001` |  |
| `GRIMIX_SECRET` | (Pflicht, ≥ 32 Zeichen) | Für `/verify` |
| `CORS_ORIGIN` | (Pflicht) | Kommagetrennte Liste erlaubter Origins |
| `CHALLENGE_TTL_SECONDS` | `90` |  |
| `TOKEN_TTL_SECONDS` | `120` |  |
| `MIN_SOLVE_MS` | `1500` | Schneller gelöst = 422 |
| `RATE_LIMIT_PER_MINUTE` | `30` | Pro IP für `/challenge` und `/complete` |
| `TRUST_PROXY` | `false` | `true` hinter Reverse Proxy, damit Rate Limit die echte IP sieht |

### Web Component (`<grimix-captcha>`)

```html
<form action="/login" method="POST">
  <input type="email" name="email" required />
  <grimix-captcha api-url="https://grimix.example.de/api" lang="de"></grimix-captcha>
  <button type="submit">Absenden</button>
</form>
```

| Attribut | Standard | Bedeutung |
| --- | --- | --- |
| `api-url` | (Pflicht) | Basis-URL des Backends |
| `name` | `grimix-token` | Name des Formularfelds |
| `lang` | Browsersprache, sonst `en` | `de` oder `en` |
| `debug` | aus | Mesh-Overlay einblenden |
| `mode` | `captcha` | `captcha` oder `speedrun` |
| `assets-base` | `/` | Wo `models/` und `mediapipe/wasm/` liegen |

- **Formular-Anbindung:** Form-associated Custom Element (`static formAssociated = true`, `ElementInternals.setFormValue`). Solange kein Token da ist, setzt das Element per `setValidity` einen Fehler, und der Browser blockiert das Absenden selbst. Fallback ohne `ElementInternals`: verstecktes `<input>` im Light DOM des Formulars.
- **Events** (alle `bubbles: true`, `composed: true`):
  - `grimix-verified` → `{ token, steps, durationMs }`
  - `grimix-error` → `{ code, message }`
  - `grimix-fallback` → `{ reason: 'no-camera' | 'permission-denied' | 'unsupported' | 'user-choice' }`
  - `grimix-stats` → `{ fps, inferenceMs, delegate, modelBytes, videoBytesSent: 0 }`, höchstens 4-mal pro Sekunde
- **Methoden:** `start()`, `reset()`.
- **Theming:** CSS Custom Properties `--grimix-accent`, `--grimix-bg`, `--grimix-fg`, `--grimix-radius`, dazu `::part(container)`.

## Challenge-Katalog & Erkennungslogik

Grimix startet mit 11 Posen: 5 aus dem Gesicht (FaceLandmarker-Blendshapes) und 6 Handgesten (GestureRecognizer). Alle Schwellenwerte sind Startwerte. Sie stehen in einem zentralen Config-Objekt und werden im Spike auf echten Geräten kalibriert.

| ID | Anzeige (de) | Modell | Regel (Startwert) |
| --- | --- | --- | --- |
| `smile` | Lächle breit | FaceLandmarker | `mouthSmileLeft` und `mouthSmileRight` beide > 0,5 |
| `blink_left` | Schließe dein linkes Auge | FaceLandmarker | linkes `eyeBlink*` > 0,5, rechtes < 0,3 |
| `blink_right` | Schließe dein rechtes Auge | FaceLandmarker | spiegelbildlich zu `blink_left` |
| `brows_up` | Zieh die Augenbrauen hoch | FaceLandmarker | `browInnerUp` > 0,5 |
| `mouth_open` | Mund weit auf | FaceLandmarker | `jawOpen` > 0,5 |
| `thumb_up` | Daumen hoch | GestureRecognizer | Kategorie `Thumb_Up`, Score > 0,6 |
| `victory` | Zeig ein Peace-Zeichen | GestureRecognizer | `Victory` > 0,6 |
| `open_palm` | Zeig deine offene Hand | GestureRecognizer | `Open_Palm` > 0,6 |
| `closed_fist` | Mach eine Faust | GestureRecognizer | `Closed_Fist` > 0,6 |
| `i_love_you` | Rock on! (I-Love-You-Zeichen) | GestureRecognizer | `ILoveYou` > 0,6 |
| `pointing_up` | Zeig mit dem Finger nach oben | GestureRecognizer | `Pointing_Up` > 0,6 |

**Achtung bei links und rechts:** Die Vorschau wird gespiegelt angezeigt, und ob MediaPipe „Left“ aus Sicht der Person oder des Bildes meint, muss der Agent im Spike empirisch prüfen. „Links“ heißt in Grimix immer: aus Sicht der Person vor der Kamera.

### Ablauf einer Challenge

1. Nutzer klickt auf „Starten“. Erst jetzt wird die Kamera angefragt und die Challenge vom Server geholt.
2. Das Widget lädt nur das Modell, das die Challenge braucht. Eine Sequenz nutzt nie Gesicht und Hand gemischt, damit pro Challenge nur ein Modell geladen wird.
3. Pro Schritt muss die Pose `holdMs` (Standard 1000 ms) am Stück erfüllt sein. Ein Fortschrittsring zeigt den Halte-Timer.
4. Nach dem letzten Schritt schickt das Widget `/complete` und setzt das Token ins Formular.
5. Läuft die Challenge ab, holt das Widget automatisch eine neue.

### Regeln für den Sequencer (reine Funktion, testbar)

- **Hysterese:** Pose gilt ab dem Einstiegswert (z. B. 0,5) als erfüllt und erst unter dem Ausstiegswert (z. B. 0,35) als verloren. Das verhindert Flackern.
- **Toleranz:** Aussetzer bis 150 ms setzen den Halte-Timer nicht zurück.
- **Sequenzen:** 2 verschiedene Schritte aus demselben Modell, nie zweimal dieselbe Pose.
- **Genau ein Gesicht bzw. eine Hand** (`numFaces: 1`, `numHands: 1`). Nichts erkannt = Hinweis „Ich sehe dich nicht“.
- Signatur als Ziel: `step(state, frameSignals, nowMs) -> state`. Keine DOM-Zugriffe, keine Zeitquelle von außen außer `nowMs`.

### Technische Vorgaben für die Erkennung

- `runningMode: 'VIDEO'` mit `detectForVideo(video, timestampMs)`. Schleife über `requestVideoFrameCallback`, sonst `requestAnimationFrame`. Läuft noch eine Inferenz, wird der Frame übersprungen.
- `delegate: 'GPU'`, bei Fehler automatisch `'CPU'`. Der aktive Delegate erscheint in den Live-Stats.
- Modelle per `fetch` laden, um die Bytes für die Stats mitzuzählen, dann als `modelAssetBuffer` übergeben.
- Kamera: `getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false })`. Das `<video>` braucht `playsinline` und `muted` (sonst Probleme in iOS Safari). Bei Erfolg, `reset()` und `disconnectedCallback` alle Tracks stoppen.
- Kamera geht nur über HTTPS oder auf `localhost`. Ohne sicheren Kontext feuert das Widget `grimix-fallback` mit `unsupported`.
- Im `debug`-Modus zeigt das Widget zusätzlich die Rohwerte der relevanten Blendshapes bzw. Gesten-Scores als Balken. Das hilft beim Kalibrieren.

## Showcase-Features & UX

Der Showcase lebt davon, dass man die Technik sieht und Spaß hat. Mobile-first heißt: Die Demo wird zuerst für ein Smartphone im Hochformat (360 px breit, Frontkamera) gebaut und dann für den Desktop erweitert.

### Live-Stats-Panel (Must)

Neben der Demo, gespeist aus dem `grimix-stats`-Event:

- FPS der Erkennung und Inferenzzeit pro Frame in ms
- Aktiver Delegate (GPU oder CPU)
- Geladenes Modell mit Größe in MB
- **Netzwerk-Log des Widgets:** jede Anfrage mit Endpoint und Bytes (also nur `/challenge` und `/complete`), dazu groß: „Videodaten an Server: 0 Bytes“ und ein Hinweis, dass man das in den DevTools nachprüfen kann

### Debug-Mesh-Overlay (Must)

Schalter „KI-Sicht“ zeichnet Gesichts-Landmarks bzw. Hand-Skelett live auf ein `<canvas>` über dem Video, gespiegelt wie die Vorschau. Dazu die Rohwerte als kleine Balken.

### Widget-Zustände

`idle` → `requesting-camera` → `loading-model` (mit Fortschrittsbalken) → `instruction` → `holding` (Fortschrittsring) → `step-done` → `verifying` → `success`. Daneben `error` und `fallback`. Jeder Zustand hat einen kurzen, freundlichen Text, Anweisungen laufen über `aria-live="polite"`.

### Speedrun-Modus (Should)

5 zufällige Posen hintereinander, die Zeit läuft mit. Die Top 10 liegen nur im `localStorage` (Zugriffe in `try/catch`, weil der Speicher fehlen oder voll sein kann). Ein Button kopiert einen Teilen-Text wie „Grimix-Speedrun: 7,4 s. Schaffst du das?“.

### Ton und Texte (Should)

Locker und mit Humor, auf Deutsch und Englisch. Beispiele:

- Zu langsam: „Hmm, das sah eher nach Montagmorgen aus. Nochmal?“
- Erfolg: „Eindeutig ein Mensch. Oder ein sehr talentierter Roboter.“
- Kein Gesicht: „Ich sehe dich nicht. Mehr Licht oder näher ran?“

### Aufbau der Landingpage

1. **Hero:** Headline „Grimix: So könnten Captchas heute aussehen“, Einzeiler zur lokalen KI, daneben die Live-Demo mit Test-Formular, Schalter „KI-Sicht“ und Button „Ohne Kamera testen“ (löst den Fallback aus).
2. **Live-Stats** direkt unter oder neben der Demo.
3. **So funktioniert’s:** 3 Schritte (Challenge holen, lokal erkennen, Token prüfen) mit kleinem Diagramm.
4. **Unter der Haube:** welche Modelle, wie groß, warum das auf einem Handy läuft.
5. **Quickstart:** Copy-Paste für HTML, React/Next.js und `docker-compose.yml`.
6. **Security & Limitations:** ehrlich und kurz, siehe nächster Abschnitt.
7. **Footer:** GitHub-Link, Lizenz, Hinweis „Ein Spaßprojekt von Sebastian“.

### Barrierefreiheit und Performance

- Der Button „Alternative nutzen“ ist immer sichtbar und löst `grimix-fallback` aus. Auf der Landingpage zeigt der Fallback einfach eine Erklärung statt eines echten Captchas.
- Start ist per Tastatur bedienbar, `prefers-reduced-motion` schaltet Animationen ab.
- Erster Seitenaufruf ohne Modelle: höchstens ca. 200 KB JavaScript (gzip). Modelle und WASM werden erst nach dem Klick auf „Starten“ geladen.

## Datenschutz & ehrliche Sicherheitsgrenzen

Grimix verspricht genau eine Sache fest: Kein Bild, kein Video und keine Landmarks verlassen das Gerät. Bot-Schutz verspricht Grimix nicht.

### Datenschutz (harte Regeln)

- An den Server gehen nur Challenge-ID, Schritt-IDs, Haltezeiten und optional FPS, Inferenzzeit und Delegate.
- Modelle und WASM liegen auf dem eigenen Server. Zur Laufzeit keine Anfragen an Google, jsDelivr oder andere CDNs.
- Kein Analytics, keine Cookies, keine Fonts von Drittanbietern.
- Der Server loggt keine Request-Bodies und speichert IPs nur im Speicher für das Rate Limit.

### Was Grimix technisch absichert

- Jede Challenge und jedes Token ist kurzlebig und genau einmal gültig.
- `/verify` ist nur mit Secret erreichbar.
- Unrealistisch schnelle Lösungen (unter `MIN_SOLVE_MS`) werden abgelehnt.

### Was Grimix nicht absichert (so steht es auf Landingpage und im README)

- **Der Server muss dem Browser glauben.** Die Erkennung läuft im Browser. Ein Skript kann `/challenge` holen, kurz warten und passende Daten an `/complete` schicken, ganz ohne Kamera. Das ist der bewusste Preis dafür, dass kein Bild das Gerät verlässt.
- **Virtuelle Kameras** (z. B. OBS) können ein vorbereitetes Video einspeisen.
- **Der Fallback ist das schwächste Glied.** In echt wäre die Sicherheit nur so gut wie das Captcha, das der Fallback anzeigt.
- **Was ein echter Einsatz bräuchte:** serverseitige Kosten für Bots (z. B. Proof-of-Work), Risikoanalyse oder Geräte-Attestierung. Das ist bewusst nicht Teil dieses Showcases.

### Bypass-Demo (Could)

Ein kleines Skript in `tools/bypass-demo/` zeigt die erste Grenze praktisch: Es löst die Challenge gegen das **eigene, lokal laufende** Backend ohne Kamera. Das Skript läuft nur gegen `localhost` (fest im Code geprüft) und wird im README als Lehrbeispiel erklärt.

## Arbeitspakete für Subagents

Die Umsetzung läuft in 5 Wellen mit 9 Arbeitspaketen (WP). Der Orchestrator macht WP0 selbst und verteilt danach jedes WP an einen eigenen Subagent. WPs in derselben Welle laufen parallel. Jeder Subagent bekommt sein WP, die Abschnitte “Schnittstellen-Verträge” und “Regeln für den Orchestrator” sowie die für ihn relevanten Abschnitte dieses Dokuments.

*Diagram: WP1 und WP2 laufen parallel, Sebastian gibt an drei Haltepunkten frei (Arbeitspakete · 5 Wellen, 3 Haltepunkte)*

Pfeile zeigen Abhängigkeiten. WP8 (gestrichelt) ist optional, WP7 prüft am Ende alle Pakete.

| WP | Welle | Inhalt | Abhängig von | Abnahme |
| --- | --- | --- | --- | --- |
| WP0 Setup & Verträge | 1 | Monorepo, `tsconfig.base.json`, ESLint, Prettier, Vitest, Root-Scripts; `packages/shared` mit Typen und `zod`-Schemas | – | `pnpm install`, `pnpm build`, `pnpm lint`, `pnpm test` laufen grün |
| WP1 Vision-Spike | 2 | `packages/vision`: Loader (Lazy, GPU/CPU), Detectors, Rules, Sequencer, Stats; Dev-Seite mit Kamera, Rohwerten und Mesh | WP0 | Alle 11 Posen auf der Dev-Seite erkennbar; Sequencer-Unit-Tests grün; Schwellenwerte in `docs/calibration.md` |
| WP2 Backend | 2 | `packages/server`: `createApp`, Router, Store mit TTL, Config, Rate Limit | WP0 | Jede Regel aus “REST-API” hat einen Test (Supertest, Fake-Timer für Ablauf) |
| WP3 Widget | 3 | `<grimix-captcha>`: Zustände, Shadow DOM, ElementInternals, Events, Overlay, i18n; Mock-Treiber (Tasten simulieren Posen) | WP1, WP2 | `examples/plain.html` funktioniert; Formular blockiert ohne Token; alle Events feuern; Kamera-Tracks werden gestoppt |
| WP5 Docker | 3 | Multi-Stage-Dockerfile, Non-Root-User, `HEALTHCHECK`, `docker-compose.yml`, PM2-Hinweise | WP2 | `docker compose up` liefert `/health` = ok; Image unter 150 MB |
| WP8 Bypass-Demo (Could) | 3 | `tools/bypass-demo/`, nur gegen `localhost` | WP2 | Skript bekommt lokal ein gültiges Token; README-Abschnitt erklärt es |
| WP4 Landingpage | 4 | `apps/web`: Static Export, Widget nur clientseitig laden, Stats-Panel, Speedrun, alle Sektionen, Script kopiert Modelle und WASM nach `public/` | WP3 | `next build` erzeugt `out/`; Demo läuft auf `localhost`; Mobile-Layout bei 360 px sauber |
| WP6 Doku | 5 | README (Pitch, Quickstart, Config-Tabelle, Security & Limitations, Credits/Lizenzen), `docs/CONCEPT.md` | WP4 | README deckt Installation bis Demo ab |
| WP7 QA & Review | 5 | Unabhängiger Subagent prüft alles gegen dieses Konzept; Playwright-E2E mit Fake-Kamera; Netzwerk-Check | alle | Siehe “Teststrategie & Definition of Done” |

### Haltepunkte für Sebastian

An drei Stellen stoppt der Orchestrator und wartet auf Sebastians Rückmeldung:

1. **Nach WP1:** Sebastian testet die Dev-Seite auf seinem Handy und bestätigt die Schwellenwerte und die FPS. Ein Agent kann keine echte Handykamera testen.
2. **Vor WP4:** kurze Abstimmung zu Look & Feel der Landingpage (Farben, Schrift, Ton).
3. **Nach WP7:** Abnahme und Entscheidung über das Veröffentlichen.

## Regeln für den Orchestrator-Agent

Der Orchestrator plant, verteilt und prüft. Er schreibt selbst nur WP0 und löst Konflikte zwischen den WPs.

**Ablauf**

1. Dieses Dokument vollständig lesen und als `docs/CONCEPT.md` ins Repo legen.
2. WP0 umsetzen und committen, bevor ein Subagent startet.
3. Pro Welle die WPs parallel an Subagents geben. Jeder Auftrag enthält: WP-Beschreibung, Abnahmekriterien, die Verträge und diese Regeln.
4. Nach jedem WP die Abnahme selbst prüfen (Tests laufen lassen, Ergebnis ansehen), erst dann die nächste Welle starten.
5. An den drei Haltepunkten stoppen und Sebastian eine kurze Zusammenfassung geben: was steht, was getestet ist, was er prüfen soll.

**Regeln für alle Agents**

- **Vertrag zuerst:** `packages/shared` und die API dürfen nur über den Orchestrator geändert werden. Braucht ein WP eine Änderung, meldet es sie, statt sie selbst zu machen.
- **Jedes WP arbeitet nur in seinem Ordner.** Ausnahmen klärt der Orchestrator.
- **Neue Abhängigkeiten** nur mit kurzer Begründung im Commit oder PR. Kleine, gepflegte Pakete bevorzugen.
- **Keine Secrets im Repo.** Nur `.env.example` mit Platzhaltern; `.env` steht in `.gitignore`.
- **Kein Veröffentlichen:** kein `npm publish`, kein Push nach ghcr, kein Deployment auf Sebastians Server. Das macht Sebastian selbst. *(Nachtrag: Das ghcr-Release läuft inzwischen über GitHub Actions bei Release-Tags, siehe `docs/DECISIONS.md` → GHCR publishing.)*
- **Keine externen Laufzeit-Anfragen:** Modelle und WASM werden im Build aus `node_modules` bzw. einem einmaligen Download-Script nach `public/` kopiert und von dort geladen.
- **Annahmen markieren:** Wo dieses Konzept eine Frage offen lässt, die einfachste sinnvolle Variante wählen und sie in `docs/DECISIONS.md` mit einem Satz festhalten.
- **Kleine Commits** mit Conventional Commits (`feat(widget): …`, `test(server): …`), ein WP pro Branch, Merge nach grüner Abnahme.
- **Code-Stil:** TypeScript strict, keine `any` ohne Kommentar, Kommentare und Bezeichner auf Englisch, UI-Texte über i18n auf Deutsch und Englisch.

## Teststrategie & Definition of Done

Getestet wird auf drei Ebenen: reine Logik mit aufgezeichneten Zahlen, das Backend per HTTP und der ganze Ablauf im Browser mit simulierter Kamera.

| Ebene | Werkzeug | Was |
| --- | --- | --- |
| Vision-Logik | Vitest | Rules und Sequencer mit **Signal-Aufnahmen**: Die Dev-Seite aus WP1 exportiert Blendshape- und Gesten-Scores pro Frame als JSON (nur Zahlen, keine Bilder). Tests prüfen Hysterese, Toleranz, Halte-Timer und Sequenzen. |
| Backend | Vitest + Supertest | Alle API-Regeln: Erfolg, Ablauf (Fake-Timer), Replay, falsche Schritte, zu schnell, falsches Secret, Rate Limit, ungültige Bodies, Config-Fehler beim Start |
| Widget | Vitest (happy-dom) + Mock-Treiber | Zustandswechsel, Events, Formular-Validierung, Aufräumen der Kamera |
| End-to-End | Playwright (Chromium) | Landingpage mit Mock-Treiber: Challenge lösen, Token im Formular, `/verify` per Testserver grün. Optional mit `--use-fake-device-for-media-stream` und einem Video-Clip |
| Privacy-Check | Playwright | Alle Netzwerk-Anfragen der Seite gehen nur an die eigene Origin und die API. Jede Anfrage an eine fremde Domain lässt den Test scheitern. |
| Manuell | Sebastian | FPS und Erkennung auf echtem Handy (Haltepunkt 1), iOS Safari und Android Chrome |

Video-Clips für den optionalen Fake-Kamera-Test nimmt Sebastian selbst auf und entscheidet, ob sie ins Repo kommen.

### Definition of Done (gesamt)

- [ ] Alle Must-Punkte aus dem Scope sind umgesetzt.
- [ ] `pnpm build`, `pnpm lint` und `pnpm test` laufen im Root grün, ebenso die Playwright-Tests.
- [ ] Der Privacy-Check findet keine Anfrage an fremde Domains.
- [ ] Die Demo läuft auf Sebastians Handy mit mindestens 20 FPS und ist in unter 10 Sekunden lösbar.
- [ ] `docker compose up` startet das Backend, `/health` antwortet.
- [ ] README und Landingpage enthalten den Abschnitt “Security & Limitations”.
- [ ] `docs/DECISIONS.md` listet alle getroffenen Annahmen.
- [ ] Der QA-Subagent (WP7) hat das Projekt gegen dieses Konzept geprüft und keine offenen Abweichungen gemeldet.

## Annahmen & offene Entscheidungen

Die folgenden Punkte sind mit einem Standard vorbelegt. Der Agent arbeitet mit dem Standard, bis Sebastian etwas anderes sagt.

| Thema | Standard | Offen für Sebastian |
| --- | --- | --- |
| Lizenz | MIT für Grimix; MediaPipe und die Modelle stehen unter Apache 2.0 und werden im README genannt | Andere Lizenz gewünscht? |
| Sprache der Landingpage | Englisch als Hauptsprache, Deutsch per Umschalter | Lieber Deutsch zuerst? |
| Demo-Adresse | Noch keine; lokal unter `localhost` | Subdomain auf sfalter.de? |
| npm-Scope `@grimix` | Nur intern im Monorepo genutzt | Vor dem Veröffentlichen prüfen, ob der Name frei ist |
| Modell-Varianten | Standard-Bundles `face_landmarker.task` und `gesture_recognizer.task` (float16) | Kleinere Varianten, falls die FPS auf dem Handy nicht reichen |
| Design | Clean und minimalistisch, eine Akzentfarbe, System-Schrift | Wird an Haltepunkt 2 abgestimmt |
