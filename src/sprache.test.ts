import { describe, expect, it } from 'vitest';
import { bereinigeDiktat, fehlertext } from './sprache';

describe('bereinigeDiktat', () => {
  it('entfernt Schlusspunkt und Leerraum, macht den Anfang groß', () => {
    expect(bereinigeDiktat('  milch kaufen. ')).toBe('Milch kaufen');
  });
  it('lässt Fragezeichen stehen und verkraftet mehrfache Leerzeichen', () => {
    expect(bereinigeDiktat('wann   kommt das  paket?')).toBe('Wann kommt das paket?');
  });
  it('gibt bei leerem Text einen leeren Text zurück', () => {
    expect(bereinigeDiktat('   ')).toBe('');
    expect(bereinigeDiktat('.')).toBe('');
  });
  it('behandelt Umlaute am Anfang', () => {
    expect(bereinigeDiktat('über uns')).toBe('Über uns');
  });
});

describe('fehlertext', () => {
  it('nennt für verweigerten Zugriff den Weg zur Lösung', () => {
    expect(fehlertext('not-allowed')).toContain('Mikrofon');
  });
  it('hat einen Standardtext', () => {
    expect(fehlertext('irgendwas')).toBe('Die Spracheingabe hat nicht geklappt.');
  });
});
