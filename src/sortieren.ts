/** Reine Rechenlogik für das Sortieren per Ziehen (ohne DOM, damit sie testbar ist). */

/**
 * Wohin rutscht das gezogene Element? `mitten` sind die ursprünglichen Mittelpunkte aller Zeilen
 * (von oben nach unten), `von` der Index der gezogenen Zeile, `zentrum` ihr aktueller Mittelpunkt.
 * Ergebnis: der neue Index (Anzahl der anderen Zeilen, deren Mitte oberhalb liegt).
 */
export function zielIndex(mitten: number[], von: number, zentrum: number): number {
  let n = 0;
  mitten.forEach((m, i) => {
    if (i !== von && m < zentrum) n++;
  });
  return n;
}

/** Verschiebt ein Element der Liste von `von` nach `nach` und gibt eine neue Liste zurück. */
export function verschiebe<T>(liste: readonly T[], von: number, nach: number): T[] {
  const kopie = [...liste];
  const [x] = kopie.splice(von, 1);
  kopie.splice(nach, 0, x);
  return kopie;
}

/** Um wie viele Zeilenschritte die Zeile `i` ausweicht, während `von` nach `nach` gezogen wird: -1, 0 oder 1. */
export function ausweichen(i: number, von: number, nach: number): -1 | 0 | 1 {
  if (i === von) return 0;
  if (von < nach && i > von && i <= nach) return -1;
  if (nach < von && i >= nach && i < von) return 1;
  return 0;
}
