import { describe, expect, it } from 'vitest';
import { anzahl, leseSicherung, sicherungsDateiname, vorTagen } from './sicherung';

const gueltig = {
  app: 'bennotiert',
  version: 1,
  exportedAt: 1,
  lists: [{ id: 'l1', name: 'Inbox', order: 0 }],
  tasks: [{ id: 't1', listId: 'l1', text: 'a', done: false, order: 0, createdAt: 1, doneAt: null }],
};

describe('sicherungsDateiname', () => {
  it('nutzt Jahr-Monat-Tag mit führenden Nullen', () => {
    expect(sicherungsDateiname(new Date(2026, 0, 5))).toBe('bennotiert-2026-01-05.json');
  });
});

describe('leseSicherung', () => {
  it('liest eine gültige Datei', () => {
    const b = leseSicherung(JSON.stringify(gueltig));
    expect(b.lists).toHaveLength(1);
    expect(b.tasks).toHaveLength(1);
  });
  it('lehnt kaputtes JSON, fremde Dateien und zu große Dateien mit deutschem Text ab', () => {
    expect(() => leseSicherung('{kaputt')).toThrow('konnte nicht gelesen');
    expect(() => leseSicherung('{"app":"anders"}')).toThrow('keine gültige');
    expect(() => leseSicherung('[]')).toThrow('keine gültige');
    expect(() => leseSicherung('{}', 30 * 1024 * 1024)).toThrow('zu groß');
  });
});

describe('vorTagen', () => {
  const jetzt = Date.UTC(2026, 11, 19, 12);
  it('beschreibt den Abstand', () => {
    expect(vorTagen(null, jetzt)).toBe('noch nie');
    expect(vorTagen(jetzt - 3600_000, jetzt)).toBe('heute');
    expect(vorTagen(jetzt - 86_400_000, jetzt)).toBe('gestern');
    expect(vorTagen(jetzt - 5 * 86_400_000, jetzt)).toBe('vor 5 Tagen');
  });
});

describe('anzahl', () => {
  it('wählt Einzahl oder Mehrzahl', () => {
    expect(anzahl(1, 'Liste', 'Listen')).toBe('1 Liste');
    expect(anzahl(0, 'Aufgabe', 'Aufgaben')).toBe('0 Aufgaben');
    expect(anzahl(2, 'Aufgabe', 'Aufgaben')).toBe('2 Aufgaben');
  });
});
