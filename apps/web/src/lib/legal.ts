/**
 * Imprint and privacy policy in German (binding) and English (translation). Facts about the
 * operator and the hosting come from config.ts, so they are maintained in one place.
 */
import type { Lang } from '@grimix/shared';
import { HOSTING, MAIN_SITE_URL, OPERATOR } from './config';

export interface LegalSection {
  heading: string;
  /** Lines rendered as one block with line breaks (addresses). */
  lines?: string[];
  paragraphs?: string[];
  list?: string[];
  /** Rendered as a mailto link after the text. */
  email?: string;
}

export interface LegalDoc {
  title: string;
  sections: LegalSection[];
}

export interface LegalMessages {
  imprint: LegalDoc;
  privacy: LegalDoc;
  back: string;
  /** Shown on the English version: the German one is binding. */
  translationNote: string | null;
  updated: string;
}

const address = (lang: Lang) => [
  OPERATOR.name,
  OPERATOR.street,
  OPERATOR.city,
  OPERATOR.country[lang],
];

const de: LegalMessages = {
  back: 'Zurück zu Grimix',
  translationNote: null,
  updated: 'Stand: Dezember 2026',
  imprint: {
    title: 'Impressum',
    sections: [
      { heading: 'Angaben gemäß § 5 DDG', lines: address('de') },
      { heading: 'Kontakt', paragraphs: ['E-Mail:'], email: OPERATOR.email },
      {
        heading: 'Verantwortlich für den Inhalt nach § 18 Abs. 2 MStV',
        lines: [OPERATOR.name, OPERATOR.street, OPERATOR.city],
      },
      {
        heading: 'Über dieses Projekt',
        paragraphs: [
          'Grimix ist ein nicht-kommerzielles Open-Source-Projekt und eine Tech-Demo. Es ist ausdrücklich kein Bot-Schutz für den produktiven Einsatz.',
          `Weitere Projekte: ${MAIN_SITE_URL.replace('https://', '')}`,
        ],
      },
    ],
  },
  privacy: {
    title: 'Datenschutzerklärung',
    sections: [
      {
        heading: '1. Verantwortlicher',
        lines: address('de'),
        paragraphs: ['E-Mail:'],
        email: OPERATOR.email,
      },
      {
        heading: '2. Das Wichtigste in Kürze',
        list: [
          'Bilder und Videos deiner Kamera verlassen dein Gerät nie. Die Erkennung läuft vollständig in deinem Browser.',
          'Keine Cookies, kein Analytics, kein Tracking, keine Werbung.',
          'Keine Anfragen an Dritte: Schriften, KI-Modelle, WebAssembly und das Video kommen von diesem Server, nicht von Google oder einem CDN.',
        ],
      },
      {
        heading: '3. Hosting und Server-Logfiles',
        paragraphs: [
          `Diese Website und das Grimix-Backend laufen auf einem Server bei ${HOSTING.provider}. Bei jedem Aufruf verarbeitet der Webserver automatisch die technisch nötigen Daten: IP-Adresse, Datum und Uhrzeit, aufgerufene Adresse, HTTP-Statuscode, übertragene Datenmenge und den User-Agent deines Browsers.`,
          `Das ist nötig, um die Seite auszuliefern und den Betrieb abzusichern (Art. 6 Abs. 1 lit. f DSGVO). Die Logfiles werden nach ${HOSTING.logRetentionDays} Tagen gelöscht und nicht mit anderen Daten zusammengeführt. Mit dem Hoster besteht ein Vertrag zur Auftragsverarbeitung.`,
        ],
      },
      {
        heading: '4. Kamera und Erkennung',
        paragraphs: [
          'Die Kamera wird erst eingeschaltet, wenn du die Demo startest und den Zugriff in deinem Browser erlaubst. Die Bilder werden ausschließlich auf deinem Gerät von einem KI-Modell ausgewertet. Weder Bilder noch Videos noch Gesichts- oder Hand-Landmarks werden übertragen oder gespeichert. Nach der Challenge wird die Kamera wieder ausgeschaltet.',
          'Statt der Kamera kannst du jederzeit die Tastatur-Demo verwenden.',
        ],
      },
      {
        heading: '5. Captcha-Anfragen an das Grimix-Backend',
        paragraphs: [
          'Zum Lösen einer Challenge sendet dein Browser an das Grimix-Backend nur: die ID der Challenge, die erkannten Posen, die Haltezeiten und optional technische Messwerte (Bildrate, Rechenzeit, GPU oder CPU), die direkt verworfen werden. Zurück kommt ein Einmal-Token, das nach der ersten Prüfung oder spätestens nach 120 Sekunden gelöscht wird.',
          'Deine IP-Adresse hält das Backend nur im Arbeitsspeicher, um zu viele Anfragen zu begrenzen, und vergisst sie nach spätestens einer Minute. Das Backend selbst schreibt keine IP-Adressen, Header oder Inhalte in Logs. Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO (Funktion und Schutz der Demo vor Missbrauch).',
          'Das Demo-Formular auf dieser Seite wird nicht abgeschickt; das Token wird nur angezeigt.',
        ],
      },
      {
        heading: '6. Speicherung im Browser',
        paragraphs: [
          'Deine Sprachwahl und die Speedrun-Bestenliste speichert die Seite im localStorage deines Browsers. Diese Daten bleiben auf deinem Gerät, werden nie übertragen und lassen sich jederzeit über die Browser-Einstellungen löschen. Sie werden nur gespeichert, weil du die Funktion selbst nutzt (§ 25 Abs. 2 Nr. 2 TDDDG).',
        ],
      },
      {
        heading: '7. Links zu anderen Websites',
        paragraphs: [
          'Links zu GitHub und zu sfalter.de werden erst verfolgt, wenn du sie anklickst. Dort gelten die Datenschutzbestimmungen der jeweiligen Anbieter.',
        ],
      },
      {
        heading: '8. Deine Rechte',
        paragraphs: [
          'Du hast das Recht auf Auskunft, Berichtigung, Löschung und Einschränkung der Verarbeitung deiner Daten, auf Datenübertragbarkeit sowie das Recht, der Verarbeitung zu widersprechen (Art. 15 bis 21 DSGVO). Schreib dazu einfach eine E-Mail an die oben genannte Adresse.',
          'Außerdem kannst du dich bei einer Datenschutz-Aufsichtsbehörde beschweren, zum Beispiel beim Hessischen Beauftragten für Datenschutz und Informationsfreiheit.',
        ],
      },
    ],
  },
};

const en: LegalMessages = {
  back: 'Back to Grimix',
  translationNote:
    'This is a translation for your convenience. Only the German version is legally binding.',
  updated: 'Last updated: December 2026',
  imprint: {
    title: 'Imprint',
    sections: [
      { heading: 'Information according to § 5 DDG', lines: address('en') },
      { heading: 'Contact', paragraphs: ['Email:'], email: OPERATOR.email },
      {
        heading: 'Responsible for the content according to § 18 (2) MStV',
        lines: [OPERATOR.name, OPERATOR.street, OPERATOR.city],
      },
      {
        heading: 'About this project',
        paragraphs: [
          'Grimix is a non-commercial open-source project and a tech demo. It is explicitly not a bot protection for production use.',
          `More projects: ${MAIN_SITE_URL.replace('https://', '')}`,
        ],
      },
    ],
  },
  privacy: {
    title: 'Privacy policy',
    sections: [
      {
        heading: '1. Controller',
        lines: address('en'),
        paragraphs: ['Email:'],
        email: OPERATOR.email,
      },
      {
        heading: '2. The short version',
        list: [
          'Images and video from your camera never leave your device. Recognition runs entirely in your browser.',
          'No cookies, no analytics, no tracking, no ads.',
          'No requests to third parties: fonts, AI models, WebAssembly and the video come from this server, not from Google or a CDN.',
        ],
      },
      {
        heading: '3. Hosting and server log files',
        paragraphs: [
          `This website and the Grimix backend run on a server at ${HOSTING.provider}. On every request the web server automatically processes the technically necessary data: IP address, date and time, requested address, HTTP status code, amount of data transferred and your browser’s user agent.`,
          `This is needed to deliver the site and keep it secure (Art. 6(1)(f) GDPR). The log files are deleted after ${HOSTING.logRetentionDays} days and are not combined with other data. A data processing agreement is in place with the hosting provider.`,
        ],
      },
      {
        heading: '4. Camera and recognition',
        paragraphs: [
          'The camera is only switched on when you start the demo and allow access in your browser. The images are analysed exclusively on your device by an AI model. No images, video, face or hand landmarks are transmitted or stored. The camera is switched off again after the challenge.',
          'You can use the keyboard demo instead of the camera at any time.',
        ],
      },
      {
        heading: '5. Captcha requests to the Grimix backend',
        paragraphs: [
          'To solve a challenge, your browser only sends the Grimix backend: the challenge ID, the recognised poses, the hold times and optionally technical measurements (frame rate, inference time, GPU or CPU), which are discarded right away. In return you get a one-time token, which is deleted after the first check or after 120 seconds at the latest.',
          'The backend keeps your IP address only in memory to limit excessive requests and forgets it after one minute at the latest. The backend itself writes no IP addresses, headers or contents to logs. The legal basis is Art. 6(1)(f) GDPR (operating the demo and protecting it against abuse).',
          'The demo form on this page is never submitted; the token is only displayed.',
        ],
      },
      {
        heading: '6. Storage in your browser',
        paragraphs: [
          'The page stores your language choice and the speedrun leaderboard in your browser’s localStorage. This data stays on your device, is never transmitted and can be deleted at any time in your browser settings. It is only stored because you use the feature yourself (§ 25(2) no. 2 TDDDG).',
        ],
      },
      {
        heading: '7. Links to other websites',
        paragraphs: [
          'Links to GitHub and to sfalter.de are only followed when you click them. The privacy policies of those providers apply there.',
        ],
      },
      {
        heading: '8. Your rights',
        paragraphs: [
          'You have the right to access, rectification, erasure and restriction of processing of your data, to data portability and to object to processing (Art. 15 to 21 GDPR). Just send an email to the address above.',
          'You can also lodge a complaint with a data protection supervisory authority, for example the Hessian Commissioner for Data Protection and Freedom of Information.',
        ],
      },
    ],
  },
};

export const LEGAL: Record<Lang, LegalMessages> = { de, en };
