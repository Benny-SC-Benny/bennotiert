/** Spracheingabe über die Spracherkennung des Browsers (Chrome auf Android, Sprache Deutsch). */

interface Ergebnisse {
  resultIndex: number;
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
}

interface Erkennung {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((e: Ergebnisse) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}

type ErkennungKlasse = new () => Erkennung;

function klasse(): ErkennungKlasse | undefined {
  const w = window as unknown as {
    SpeechRecognition?: ErkennungKlasse;
    webkitSpeechRecognition?: ErkennungKlasse;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

export const spracheMoeglich = () => !!klasse();

/** Macht aus dem erkannten Text eine saubere Aufgabe: ohne Schlusspunkt, erster Buchstabe groß. */
export function bereinigeDiktat(roh: string): string {
  const t = roh.trim().replace(/\s+/g, ' ').replace(/[.。]+$/, '').trim();
  return t ? t[0].toLocaleUpperCase('de-DE') + t.slice(1) : '';
}

export function fehlertext(code: string): string {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Kein Zugriff aufs Mikrofon. Erlaube ihn in den Website-Einstellungen von Chrome.';
    case 'no-speech':
      return 'Ich habe nichts gehört. Versuch es nochmal.';
    case 'network':
      return 'Die Spracherkennung braucht Internet.';
    case 'audio-capture':
      return 'Es wurde kein Mikrofon gefunden.';
    default:
      return 'Die Spracheingabe hat nicht geklappt.';
  }
}

export interface Aufnahme {
  stoppen: () => void;
}

/**
 * Startet eine Aufnahme. `zwischen` liefert laufend den bisher erkannten Text,
 * `fertig` genau einmal den Endtext (leer, wenn nichts erkannt wurde), `fehler` einen deutschen Text.
 */
export function aufnehmen(cb: {
  zwischen: (text: string) => void;
  fertig: (text: string) => void;
  fehler: (text: string) => void;
}): Aufnahme | null {
  const K = klasse();
  if (!K) return null;
  const r = new K();
  r.lang = 'de-DE';
  r.interimResults = true;
  r.continuous = false;
  r.maxAlternatives = 1;

  let text = '';
  let beendet = false;
  const abschliessen = () => {
    if (beendet) return;
    beendet = true;
    cb.fertig(bereinigeDiktat(text));
  };

  r.onresult = (e) => {
    let gesamt = '';
    for (let i = 0; i < e.results.length; i++) gesamt += e.results[i][0].transcript;
    text = gesamt;
    cb.zwischen(gesamt);
  };
  r.onerror = (e) => {
    if (e.error === 'aborted') return;
    beendet = true;
    cb.fehler(fehlertext(e.error));
  };
  r.onend = abschliessen;
  r.start();
  return { stoppen: () => r.stop() };
}
