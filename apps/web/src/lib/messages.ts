/**
 * All landing page copy in English (default) and German. `de` is typed as `Messages`, so a missing
 * key in either language is a type error.
 */
import type { Lang } from '@grimix/shared';
import type { SnippetId } from './snippets';

export interface TitledText {
  title: string;
  body: string;
}

/** One part of a Grimix setup in the Quickstart: what it is and where it lives. */
export interface Piece extends TitledText {
  where: string;
}

export interface Messages {
  meta: { title: string; description: string; imageAlt: string };
  nav: { skip: string; github: string; language: string; sections: string };
  hero: { lead: string; title: string; lede: string; promise: string };
  demo: {
    label: string;
    controls: string;
    aiVision: string;
    aiVisionHint: string;
    options: string;
    speedrun: string;
    input: string;
    camera: string;
    keyboard: string;
    speedrunHint: string;
    loading: string;
  };
  form: {
    legend: string;
    submit: string;
    locked: string;
    unlocked: string;
    sentTitle: string;
    sentToken: string;
    sentBackend: string;
    again: string;
  };
  fallback: { title: string; body: string; keyboardCta: string };
  board: {
    title: string;
    empty: string;
    face: string;
    hand: string;
    lastRun: (time: string, rank: number | null) => string;
    shareNote: string;
    storageNote: string;
  };
  stats: {
    title: string;
    fps: string;
    inference: string;
    delegate: string;
    model: string;
    waiting: string;
    mockModel: string;
    videoSent: string;
    devtools: string;
    network: string;
    networkEmpty: string;
    up: string;
    down: string;
    status: string;
    networkError: string;
  };
  video: { title: string; intro: string; label: string; mute: string; unmute: string };
  how: {
    title: string;
    intro: string;
    steps: [TitledText, TitledText, TitledText];
    diagram: {
      label: string;
      browser: string;
      camera: string;
      model: string;
      stays: string;
      server: string;
      backend: string;
      challenge: string;
      token: string;
      verify: string;
      form: string;
    };
  };
  hood: {
    title: string;
    intro: string;
    facts: { term: string; value: string; body: string }[];
  };
  quick: {
    title: string;
    intro: string;
    pieces: [Piece, Piece, Piece];
    glue: string;
    tabs: string;
    steps: Record<SnippetId, { label: string; note: string }>;
    more: string;
    moreLink: string;
    copy: string;
    copied: string;
    copyFailed: string;
  };
  security: {
    title: string;
    intro: string;
    items: TitledText[];
    bypass: string;
    bypassLink: string;
    outro: string;
  };
  footer: {
    madeBy: string;
    source: string;
    license: string;
    credits: string;
    privacy: string;
  };
}

const en: Messages = {
  meta: {
    title: 'Grimix – What captchas could look like today',
    description:
      'A playful captcha: pull a face or make a gesture, and a small AI recognises it right in your browser. Not a single video frame leaves your device.',
    imageAlt:
      'Pull a face. A tiny AI spots it live in your browser: the Grimix captcha asks for a big smile and tracks a face mesh.',
  },
  nav: {
    skip: 'Skip to the demo',
    github: 'GitHub',
    language: 'Language',
    sections: 'Sections',
  },
  hero: {
    lead: 'Grimix:',
    title: 'What captchas could look like today',
    lede: 'Forget traffic lights and blurry crosswalks. Pull a face or make a hand gesture, and a tiny AI model recognises it live in your browser – on a laptop or a mid-range phone.',
    promise:
      'Your camera feed never leaves your device. The server only ever sees a challenge ID and a few numbers.',
  },
  demo: {
    label: 'Live demo',
    controls: 'Demo options',
    aiVision: 'AI vision',
    aiVisionHint: 'Face mesh or hand skeleton, plus the raw scores.',
    options: 'Demo options',
    speedrun: 'Speedrun mode',
    input: 'Input',
    camera: 'Camera',
    keyboard: 'Keyboard',
    speedrunHint: 'Five poses against the clock. Times stay in this browser.',
    loading: 'Loading the widget…',
  },
  form: {
    legend: 'Live demo · tick the box',
    submit: 'Sign up',
    locked: 'Form locked until the captcha hands over a token.',
    unlocked: 'Token received. The form can be sent.',
    sentTitle: 'Form sent (well, almost)',
    sentToken: 'This one-time token would travel with the form:',
    sentBackend:
      'A real website backend would now call POST /api/verify once, with its secret in the Authorization header, and only accept the sign-up on success: true. This page doesn’t do that, because a secret in the browser is no secret.',
    again: 'Start over',
  },
  fallback: {
    title: 'No camera, no problem (here, anyway)',
    body: 'On a real website, this is where an alternative check would appear, and it would be exactly as strong as that alternative. This demo has no alternative captcha, just this honest note.',
    keyboardCta: 'Try the keyboard demo instead',
  },
  board: {
    title: 'Local leaderboard',
    empty: 'No runs yet. Switch to Speedrun and press Start.',
    face: 'face',
    hand: 'hand',
    lastRun: (time, rank) =>
      rank
        ? `Last run: ${time}, rank ${rank}. Not bad for a human.`
        : `Last run: ${time}. Warm-up round?`,
    shareNote: 'Want to brag? The copy button is in the widget after a run.',
    storageNote: 'Stored in localStorage only. Clear your site data and it’s gone.',
  },
  stats: {
    title: 'Live stats',
    fps: 'Detection',
    inference: 'Inference per frame',
    delegate: 'Runs on',
    model: 'Model',
    waiting: 'Tick “I’m human” in the widget and the numbers come alive.',
    mockModel: 'none (keyboard demo)',
    videoSent: 'Video data sent to the server',
    devtools:
      'Don’t take our word for it: open DevTools → Network. You’ll only find /challenge and /complete, a few hundred bytes each.',
    network: 'Requests by the widget',
    networkEmpty: 'Nothing sent yet.',
    up: 'sent',
    down: 'received',
    status: 'Status',
    networkError: 'network error',
  },
  video: {
    title: 'Grimix in 23 seconds',
    intro: 'No camera handy right now? Here is the whole thing in one short clip.',
    label: 'Launch video: Grimix in 23 seconds',
    mute: 'Mute video',
    unmute: 'Unmute video',
  },
  how: {
    title: 'How it works',
    intro:
      'Three steps, and only the middle one involves your face. That one happens on your device.',
    steps: [
      {
        title: 'Get a challenge',
        body: 'The widget asks the Grimix server for a challenge: one or two random poses, a hold time and an expiry. No camera yet.',
      },
      {
        title: 'Recognise it locally',
        body: 'MediaPipe runs in your browser via WebAssembly and WebGL, checks every frame for the pose and times how long you hold it. Frames go to the model, never to the network.',
      },
      {
        title: 'Verify the token',
        body: 'The widget reports which poses were held and for how long, and gets a one-time token for the form. The website’s backend checks it once with a secret.',
      },
    ],
    diagram: {
      label:
        'Diagram: camera frames go only to the AI model inside the browser. The browser exchanges a challenge ID and a token with the Grimix server, and the website backend verifies the token with its secret.',
      browser: 'Your browser',
      camera: 'Camera',
      model: 'AI model',
      stays: 'frames stay here',
      server: 'Grimix server',
      backend: 'Website backend',
      challenge: 'challenge + poses',
      token: 'one-time token',
      verify: 'verify with secret',
      form: 'form + token',
    },
  },
  hood: {
    title: 'Under the hood',
    intro:
      'No GPU farm, no upload, no magic. Just two compact models from Google’s MediaPipe and a browser that is better at maths than you’d think.',
    facts: [
      {
        term: 'Face Landmarker',
        value: '3.8 MB',
        body: '478 face landmarks and 52 blendshapes like “smile left” or “jaw open”. Handles smiles, winks, raised brows and open mouths.',
      },
      {
        term: 'Gesture Recognizer',
        value: '8.4 MB',
        body: 'A hand skeleton with 21 points plus gesture classes: thumbs up, victory, open palm, fist, rock on, pointing up.',
      },
      {
        term: 'float16, one at a time',
        value: '1 model',
        body: 'Each challenge uses either face or hand, so only one model is downloaded, and only after you press Start. It’s cached afterwards.',
      },
      {
        term: 'WebAssembly + WebGL',
        value: 'GPU → CPU',
        body: 'Inference runs on the GPU via WebGL and falls back to the CPU automatically. A mid-range phone manages 20+ frames per second.',
      },
      {
        term: 'Self-hosted, telemetry off',
        value: '0 calls home',
        body: 'Models and WASM come from this server. MediaPipe’s built-in usage logging is patched out, so nothing pings Google at runtime.',
      },
      {
        term: 'Tiny first load',
        value: '≈ 15 KB',
        body: 'The widget itself is about 15 KB gzipped. The AI stack is only fetched when somebody actually wants to pull a face.',
      },
    ],
  },
  quick: {
    title: 'Quickstart',
    intro:
      'A Grimix setup has three parts, and each one lives in a different place. Set them up in this order, about 15 minutes in total.',
    pieces: [
      {
        title: 'Grimix backend',
        where: 'Your server, as a Docker container',
        body: 'A small service that hands out challenges and one-time tokens. Ready-made image, configured with one .env file.',
      },
      {
        title: 'Widget files',
        where: 'Your website, as static files',
        body: 'The <grimix-captcha> script, two AI models and the MediaPipe runtime, served from the same domain as your form.',
      },
      {
        title: 'Token check',
        where: 'Your website’s backend',
        body: 'A few lines in the code that already handles the form, asking the Grimix backend whether the token is real.',
      },
    ],
    glue: 'Two settings connect everything: CORS_ORIGIN is the address of your website (only it may use the API), and GRIMIX_SECRET is a shared password between the Grimix backend and your backend that never reaches the browser.',
    tabs: 'Setup steps',
    steps: {
      server: {
        label: '1 · Backend',
        note: 'Runs on your server. Replace https://www.example.com with your website’s address. Put the backend behind HTTPS on its own subdomain (Caddy, nginx or your hosting panel’s proxy to port 3001). Run exactly one container: open challenges live in memory. Update later with docker compose pull && docker compose up -d.',
      },
      files: {
        label: '2 · Widget files',
        note: 'Build once on your computer, then upload the three folders to the root of your website, next to your own pages. They must be served over HTTPS (the camera needs it). If they cannot go into the root, set assets-base on the element to their folder.',
      },
      html: {
        label: '3 · Form (HTML)',
        note: 'Goes into your page. Put the element inside the form and use your API URL from step 1. The browser refuses to submit the form until a challenge is solved; then the token is sent as the field grimix-token. Using a Content-Security-Policy? Allow your API in connect-src and add wasm-unsafe-eval to script-src.',
      },
      react: {
        label: '3 · Form (React)',
        note: 'The same as the HTML tab, for React and Next.js. The widget files from step 2 go into public/, and the script is loaded on the client from your own domain instead of being bundled, because MediaPipe’s dynamic import trips up bundlers.',
      },
      verify: {
        label: '4 · Check token',
        note: 'Goes into your website’s backend, where the form arrives. Each token works once and for 120 seconds. Only accept the form if success is true. The example uses Express; it is a single POST request in any language.',
      },
    },
    more: 'All options, events, theming and a troubleshooting table:',
    moreLink: 'README on GitHub',
    copy: 'Copy',
    copied: 'Copied',
    copyFailed: 'Copy failed',
  },
  security: {
    title: 'Security & limitations',
    intro:
      'Grimix makes exactly one hard promise: no image, no video and no landmarks leave your device. It does not promise to stop bots. Here’s why, without the marketing.',
    items: [
      {
        title: 'The server has to trust the browser',
        body: 'Recognition happens on your device, so the server only receives challenge IDs, pose names and timings. A script can fetch a challenge, wait two seconds and report the “right” poses without any camera. That’s the deliberate price of keeping your face private.',
      },
      {
        title: 'Virtual cameras exist',
        body: 'Tools like OBS can feed a pre-recorded video into the browser. The model happily recognises a smile from 2019.',
      },
      {
        title: 'The fallback is the weakest link',
        body: 'Every captcha needs an alternative for people without a camera. In real life, the whole thing is only as strong as that alternative.',
      },
      {
        title: 'What a real deployment would need',
        body: 'Server-side cost for bots (proof-of-work, for example), risk analysis across requests, or device attestation. All deliberately out of scope for a showcase.',
      },
      {
        title: 'What is enforced',
        body: 'Challenges and tokens are short-lived and single-use, poses must match in order and be held long enough, solutions faster than the server’s minimum time are rejected, and /verify needs the secret. That slows a bot down. It doesn’t stop it.',
      },
    ],
    bypass:
      'Want proof? tools/bypass-demo in the repo solves a challenge against your own local backend in about twenty lines of HTTP, no camera involved. It refuses to talk to anything but localhost.',
    bypassLink: 'Read the bypass demo',
    outro:
      'So: a fun look at what on-device AI can do today. Please don’t put it in front of your bank.',
  },
  footer: {
    madeBy: 'A fun project by Sebastian',
    source: 'Source on GitHub',
    license: 'Grimix is MIT licensed.',
    credits: 'MediaPipe and its models: Apache 2.0, by Google. Geist font: SIL Open Font License.',
    privacy: 'No analytics, no cookies, no third-party requests.',
  },
};

const de: Messages = {
  meta: {
    title: 'Grimix – So könnten Captchas heute aussehen',
    description:
      'Ein verspieltes Captcha: Grimasse ziehen oder Geste zeigen, und eine kleine KI erkennt sie direkt im Browser. Kein einziges Videobild verlässt dein Gerät.',
    imageAlt:
      'Pull a face. A tiny AI spots it live in your browser: Das Grimix-Captcha bittet um ein breites Lächeln und verfolgt ein Gesichtsnetz.',
  },
  nav: {
    skip: 'Zur Demo springen',
    github: 'GitHub',
    language: 'Sprache',
    sections: 'Abschnitte',
  },
  hero: {
    lead: 'Grimix:',
    title: 'So könnten Captchas heute aussehen',
    lede: 'Schluss mit Ampeln und verwaschenen Zebrastreifen. Zieh eine Grimasse oder zeig eine Handgeste, und ein winziges KI-Modell erkennt sie live in deinem Browser – am Laptop oder auf einem Mittelklasse-Handy.',
    promise:
      'Dein Kamerabild verlässt nie dein Gerät. Der Server sieht nur eine Challenge-ID und ein paar Zahlen.',
  },
  demo: {
    label: 'Live-Demo',
    controls: 'Demo-Optionen',
    aiVision: 'KI-Sicht',
    aiVisionHint: 'Gesichtsnetz oder Hand-Skelett, dazu die Rohwerte.',
    options: 'Demo-Optionen',
    speedrun: 'Speedrun-Modus',
    input: 'Eingabe',
    camera: 'Kamera',
    keyboard: 'Tastatur',
    speedrunHint: 'Fünf Posen gegen die Uhr. Zeiten bleiben in diesem Browser.',
    loading: 'Widget wird geladen…',
  },
  form: {
    legend: 'Live-Demo · Kästchen anklicken',
    submit: 'Anmelden',
    locked: 'Formular gesperrt, bis das Captcha ein Token liefert.',
    unlocked: 'Token erhalten. Das Formular kann abgeschickt werden.',
    sentTitle: 'Formular gesendet (na ja, fast)',
    sentToken: 'Dieses Einmal-Token würde mit dem Formular mitgeschickt:',
    sentBackend:
      'Ein echtes Website-Backend würde jetzt einmal POST /api/verify aufrufen, mit seinem Secret im Authorization-Header, und die Anmeldung nur bei success: true annehmen. Diese Seite macht das nicht, denn ein Secret im Browser ist kein Secret.',
    again: 'Nochmal von vorn',
  },
  fallback: {
    title: 'Keine Kamera, kein Problem (zumindest hier)',
    body: 'Auf einer echten Website käme an dieser Stelle eine alternative Prüfung, und die wäre genau so stark wie diese Alternative. Diese Demo hat kein Ersatz-Captcha, nur diesen ehrlichen Hinweis.',
    keyboardCta: 'Stattdessen die Tastatur-Demo testen',
  },
  board: {
    title: 'Lokale Bestenliste',
    empty: 'Noch keine Läufe. Wechsle zu Speedrun und drück auf Starten.',
    face: 'Gesicht',
    hand: 'Hand',
    lastRun: (time, rank) =>
      rank
        ? `Letzter Lauf: ${time}, Platz ${rank}. Nicht schlecht für einen Menschen.`
        : `Letzter Lauf: ${time}. Aufwärmrunde?`,
    shareNote: 'Angeben? Der Kopieren-Button steckt nach einem Lauf im Widget.',
    storageNote: 'Nur im localStorage gespeichert. Websitedaten löschen, und weg ist sie.',
  },
  stats: {
    title: 'Live-Werte',
    fps: 'Erkennung',
    inference: 'Inferenz pro Bild',
    delegate: 'Läuft auf',
    model: 'Modell',
    waiting: 'Klick im Widget auf „Ich bin ein Mensch“, dann kommen hier die Zahlen.',
    mockModel: 'keins (Tastatur-Demo)',
    videoSent: 'Videodaten an den Server',
    devtools:
      'Glaub uns kein Wort: Öffne die DevTools → Netzwerk. Dort findest du nur /challenge und /complete, je ein paar hundert Bytes.',
    network: 'Anfragen des Widgets',
    networkEmpty: 'Noch nichts gesendet.',
    up: 'gesendet',
    down: 'empfangen',
    status: 'Status',
    networkError: 'Netzwerkfehler',
  },
  video: {
    title: 'Grimix in 23 Sekunden',
    intro: 'Gerade keine Kamera zur Hand? Hier ist alles in einem kurzen Clip.',
    label: 'Launch-Video: Grimix in 23 Sekunden',
    mute: 'Video stummschalten',
    unmute: 'Ton einschalten',
  },
  how: {
    title: 'So funktioniert’s',
    intro:
      'Drei Schritte, und nur beim mittleren geht es um dein Gesicht. Der passiert auf deinem Gerät.',
    steps: [
      {
        title: 'Challenge holen',
        body: 'Das Widget fragt beim Grimix-Server eine Challenge an: ein oder zwei zufällige Posen, eine Haltezeit und ein Ablaufdatum. Noch ohne Kamera.',
      },
      {
        title: 'Lokal erkennen',
        body: 'MediaPipe läuft per WebAssembly und WebGL in deinem Browser, prüft jedes Bild auf die Pose und misst, wie lange du sie hältst. Die Bilder gehen ans Modell, nie ins Netz.',
      },
      {
        title: 'Token prüfen',
        body: 'Das Widget meldet, welche Posen wie lange gehalten wurden, und bekommt ein Einmal-Token fürs Formular. Das Backend der Website prüft es einmal mit einem Secret.',
      },
    ],
    diagram: {
      label:
        'Diagramm: Kamerabilder gehen nur an das KI-Modell im Browser. Der Browser tauscht mit dem Grimix-Server eine Challenge-ID und ein Token aus, das Website-Backend prüft das Token mit seinem Secret.',
      browser: 'Dein Browser',
      camera: 'Kamera',
      model: 'KI-Modell',
      stays: 'Bilder bleiben hier',
      server: 'Grimix-Server',
      backend: 'Website-Backend',
      challenge: 'Challenge + Posen',
      token: 'Einmal-Token',
      verify: 'Prüfung mit Secret',
      form: 'Formular + Token',
    },
  },
  hood: {
    title: 'Unter der Haube',
    intro:
      'Keine GPU-Farm, kein Upload, keine Magie. Nur zwei kompakte Modelle aus Googles MediaPipe und ein Browser, der besser rechnen kann, als man denkt.',
    facts: [
      {
        term: 'Face Landmarker',
        value: '3,8 MB',
        body: '478 Gesichtspunkte und 52 Blendshapes wie „Lächeln links“ oder „Kiefer offen“. Zuständig für Lächeln, Zwinkern, Augenbrauen und offenen Mund.',
      },
      {
        term: 'Gesture Recognizer',
        value: '8,4 MB',
        body: 'Ein Hand-Skelett mit 21 Punkten plus Gesten-Klassen: Daumen hoch, Peace, offene Hand, Faust, Rock on, Zeigefinger hoch.',
      },
      {
        term: 'float16, immer nur eins',
        value: '1 Modell',
        body: 'Jede Challenge nutzt entweder Gesicht oder Hand, also wird nur ein Modell geladen, und erst nach dem Klick auf Starten. Danach liegt es im Cache.',
      },
      {
        term: 'WebAssembly + WebGL',
        value: 'GPU → CPU',
        body: 'Die Inferenz läuft per WebGL auf der GPU und weicht automatisch auf die CPU aus. Ein Mittelklasse-Handy schafft über 20 Bilder pro Sekunde.',
      },
      {
        term: 'Selbst gehostet, Telemetrie aus',
        value: '0 Anrufe nach Hause',
        body: 'Modelle und WASM kommen von diesem Server. Das eingebaute Nutzungs-Logging von MediaPipe ist herausgepatcht, zur Laufzeit funkt nichts zu Google.',
      },
      {
        term: 'Kleiner erster Aufruf',
        value: '≈ 15 KB',
        body: 'Das Widget selbst hat etwa 15 KB gzip. Der KI-Teil wird erst geladen, wenn wirklich jemand eine Grimasse ziehen will.',
      },
    ],
  },
  quick: {
    title: 'Quickstart',
    intro:
      'Ein Grimix-Setup besteht aus drei Teilen, und jeder lebt an einem anderen Ort. In dieser Reihenfolge einrichten, insgesamt etwa 15 Minuten.',
    pieces: [
      {
        title: 'Grimix-Backend',
        where: 'Dein Server, als Docker-Container',
        body: 'Ein kleiner Dienst, der Challenges und Einmal-Tokens ausgibt. Fertiges Image, konfiguriert über eine einzige .env-Datei.',
      },
      {
        title: 'Widget-Dateien',
        where: 'Deine Website, als statische Dateien',
        body: 'Das <grimix-captcha>-Skript, zwei KI-Modelle und die MediaPipe-Runtime, ausgeliefert von derselben Domain wie dein Formular.',
      },
      {
        title: 'Token-Prüfung',
        where: 'Das Backend deiner Website',
        body: 'Ein paar Zeilen in dem Code, der das Formular ohnehin verarbeitet: Er fragt das Grimix-Backend, ob das Token echt ist.',
      },
    ],
    glue: 'Zwei Einstellungen verbinden alles: CORS_ORIGIN ist die Adresse deiner Website (nur sie darf die API nutzen), und GRIMIX_SECRET ist ein gemeinsames Passwort zwischen Grimix-Backend und deinem Backend, das nie im Browser landet.',
    tabs: 'Einrichtungsschritte',
    steps: {
      server: {
        label: '1 · Backend',
        note: 'Läuft auf deinem Server. https://www.example.com durch die Adresse deiner Website ersetzen. Das Backend per HTTPS auf einer eigenen Subdomain erreichbar machen (Caddy, nginx oder der Proxy deines Hosting-Panels auf Port 3001). Genau ein Container: Offene Challenges liegen im Speicher. Später aktualisieren mit docker compose pull && docker compose up -d.',
      },
      files: {
        label: '2 · Widget-Dateien',
        note: 'Einmal auf deinem Rechner bauen, dann die drei Ordner ins Hauptverzeichnis deiner Website hochladen, neben deine eigenen Seiten. Sie müssen über HTTPS ausgeliefert werden (die Kamera verlangt das). Wenn sie nicht ins Hauptverzeichnis können, am Element assets-base auf ihren Ordner setzen.',
      },
      html: {
        label: '3 · Formular (HTML)',
        note: 'Kommt in deine Seite. Das Element ins Formular setzen und deine API-URL aus Schritt 1 eintragen. Der Browser schickt das Formular erst ab, wenn eine Challenge gelöst ist; dann geht das Token als Feld grimix-token mit. Du nutzt eine Content-Security-Policy? Deine API in connect-src erlauben und wasm-unsafe-eval zu script-src hinzufügen.',
      },
      react: {
        label: '3 · Formular (React)',
        note: 'Dasselbe wie im HTML-Tab, für React und Next.js. Die Widget-Dateien aus Schritt 2 kommen nach public/, und das Skript wird clientseitig von deiner eigenen Domain geladen statt gebündelt, weil der dynamische Import von MediaPipe Bundler stolpern lässt.',
      },
      verify: {
        label: '4 · Token prüfen',
        note: 'Kommt ins Backend deiner Website, dort wo das Formular ankommt. Jedes Token gilt einmal und 120 Sekunden lang. Das Formular nur bei success: true annehmen. Das Beispiel nutzt Express; in jeder Sprache ist es ein einziger POST-Request.',
      },
    },
    more: 'Alle Optionen, Events, Theming und eine Tabelle für die Fehlersuche:',
    moreLink: 'README auf GitHub',
    copy: 'Kopieren',
    copied: 'Kopiert',
    copyFailed: 'Kopieren fehlgeschlagen',
  },
  security: {
    title: 'Security & Limitations',
    intro:
      'Grimix gibt genau ein festes Versprechen: Kein Bild, kein Video und keine Landmarks verlassen dein Gerät. Bot-Schutz verspricht es nicht. Hier ist der Grund, ohne Marketing.',
    items: [
      {
        title: 'Der Server muss dem Browser glauben',
        body: 'Die Erkennung läuft auf deinem Gerät, also bekommt der Server nur Challenge-IDs, Posennamen und Zeiten. Ein Skript kann eine Challenge holen, zwei Sekunden warten und die „richtigen“ Posen melden, ganz ohne Kamera. Das ist der bewusste Preis dafür, dass dein Gesicht privat bleibt.',
      },
      {
        title: 'Virtuelle Kameras gibt es',
        body: 'Tools wie OBS können ein vorbereitetes Video in den Browser einspeisen. Das Modell erkennt auch ein Lächeln von 2019.',
      },
      {
        title: 'Der Fallback ist das schwächste Glied',
        body: 'Jedes Captcha braucht eine Alternative für Leute ohne Kamera. In echt ist das Ganze nur so stark wie diese Alternative.',
      },
      {
        title: 'Was ein echter Einsatz bräuchte',
        body: 'Serverseitige Kosten für Bots (zum Beispiel Proof-of-Work), Risikoanalyse über viele Anfragen oder Geräte-Attestierung. Alles bewusst nicht Teil dieses Showcases.',
      },
      {
        title: 'Was abgesichert ist',
        body: 'Challenges und Tokens sind kurzlebig und nur einmal gültig, Posen müssen in der richtigen Reihenfolge lange genug gehalten werden, zu schnelle Lösungen lehnt der Server ab, und /verify braucht das Secret. Das bremst einen Bot. Aufhalten tut es ihn nicht.',
      },
    ],
    bypass:
      'Beweis gefällig? tools/bypass-demo im Repo löst eine Challenge gegen dein eigenes lokales Backend in rund zwanzig Zeilen HTTP, ganz ohne Kamera. Mit etwas anderem als localhost redet es nicht.',
    bypassLink: 'Zur Bypass-Demo',
    outro:
      'Also: ein spaßiger Blick darauf, was On-Device-KI heute kann. Bitte nicht vor dein Online-Banking stellen.',
  },
  footer: {
    madeBy: 'Ein Spaßprojekt von Sebastian',
    source: 'Quellcode auf GitHub',
    license: 'Grimix steht unter der MIT-Lizenz.',
    credits:
      'MediaPipe und die Modelle: Apache 2.0, von Google. Schrift Geist: SIL Open Font License.',
    privacy: 'Kein Analytics, keine Cookies, keine Anfragen an Dritte.',
  },
};

export const MESSAGES: Readonly<Record<Lang, Messages>> = { en, de };
