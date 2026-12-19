import { describe, expect, it } from 'vitest';
import { ausweichen, verschiebe, zielIndex } from './sortieren';

const mitten = [50, 110, 170, 230]; // vier Zeilen im Abstand 60

describe('zielIndex', () => {
  it('bleibt am Platz, solange man nicht über die Nachbarmitte zieht', () => {
    expect(zielIndex(mitten, 1, 110)).toBe(1);
    expect(zielIndex(mitten, 1, 150)).toBe(1);
  });
  it('rutscht nach unten, sobald die Mitte unter der nächsten Mitte liegt', () => {
    expect(zielIndex(mitten, 1, 171)).toBe(2);
    expect(zielIndex(mitten, 0, 1000)).toBe(3);
  });
  it('rutscht nach oben', () => {
    expect(zielIndex(mitten, 3, 49)).toBe(0);
    expect(zielIndex(mitten, 3, 100)).toBe(1);
    expect(zielIndex(mitten, 2, -500)).toBe(0);
  });
});

describe('verschiebe', () => {
  it('verschiebt nach unten und oben, ohne das Original zu ändern', () => {
    const l = ['a', 'b', 'c', 'd'];
    expect(verschiebe(l, 0, 2)).toEqual(['b', 'c', 'a', 'd']);
    expect(verschiebe(l, 3, 1)).toEqual(['a', 'd', 'b', 'c']);
    expect(verschiebe(l, 2, 2)).toEqual(l);
    expect(l).toEqual(['a', 'b', 'c', 'd']);
  });
});

describe('ausweichen', () => {
  it('Zeilen zwischen alter und neuer Position weichen aus', () => {
    // Zeile 0 wird nach 2 gezogen: 1 und 2 rücken nach oben
    expect([0, 1, 2, 3].map((i) => ausweichen(i, 0, 2))).toEqual([0, -1, -1, 0]);
    // Zeile 3 wird nach 1 gezogen: 1 und 2 rücken nach unten
    expect([0, 1, 2, 3].map((i) => ausweichen(i, 3, 1))).toEqual([0, 1, 1, 0]);
  });
  it('ohne Bewegung weicht niemand aus', () => {
    expect([0, 1, 2].map((i) => ausweichen(i, 1, 1))).toEqual([0, 0, 0]);
  });
});
