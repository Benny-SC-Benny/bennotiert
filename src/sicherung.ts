import { pruefeSicherung, type Backup } from './db';

const MAX_BYTES = 20 * 1024 * 1024;

export function sicherungsDateiname(d: Date): string {
  const z = (n: number) => String(n).padStart(2, '0');
  return `bennotiert-${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}.json`;
}

/** Liest den Text einer ausgewählten Datei und prüft ihn. Wirft deutsche Fehlermeldungen. */
export function leseSicherung(text: string, groesse = text.length): Backup {
  if (groesse > MAX_BYTES) throw new Error('Die Datei ist zu groß für eine Sicherung.');
  let roh: unknown;
  try {
    roh = JSON.parse(text);
  } catch {
    throw new Error('Die Datei konnte nicht gelesen werden. Ist es eine Bennotiert-Sicherung?');
  }
  return pruefeSicherung(roh);
}

/** „noch nie“, „heute“, „gestern“ oder „vor n Tagen“. */
export function vorTagen(zeit: number | null, jetzt = Date.now()): string {
  if (zeit === null) return 'noch nie';
  const tage = Math.floor((jetzt - zeit) / 86_400_000);
  if (tage <= 0) return 'heute';
  if (tage === 1) return 'gestern';
  return `vor ${tage} Tagen`;
}

/** „1 Liste“, „2 Listen“. */
export function anzahl(n: number, einzahl: string, mehrzahl: string): string {
  return `${n} ${n === 1 ? einzahl : mehrzahl}`;
}
