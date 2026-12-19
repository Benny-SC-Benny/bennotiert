import { useEffect, useRef, useState } from 'preact/hooks';
import { aufnehmen, spracheMoeglich, type Aufnahme } from './sprache';
import {
  addTask, clearDone, deleteTask, ensureStandardListe, getTasks, restoreTask, setDone,
  type Aufgabe, type Liste,
} from './db';

type Hinweis = { text: string; rueckgaengig?: () => Promise<void> };

export function App() {
  const [liste, setListe] = useState<Liste | null>(null);
  const [aufgaben, setAufgaben] = useState<Aufgabe[]>([]);
  const [text, setText] = useState('');
  const [hinweis, setHinweis] = useState<Hinweis | null>(null);
  const [erledigteOffen, setErledigteOffen] = useState(false);
  const [hoertZu, setHoertZu] = useState(false);
  const [zwischen, setZwischen] = useState('');
  const aufnahme = useRef<Aufnahme | null>(null);
  const eingabe = useRef<HTMLInputElement>(null);
  const timer = useRef<number | undefined>(undefined);

  const laden = async (l: Liste) => setAufgaben(await getTasks(l.id));

  const zeigeHinweis = (h: Hinweis, ms = 5000) => {
    clearTimeout(timer.current);
    setHinweis(h);
    timer.current = window.setTimeout(() => setHinweis(null), ms);
  };

  const fehler = (e: unknown) =>
    zeigeHinweis({ text: e instanceof Error ? e.message : 'Das hat nicht geklappt.' });

  useEffect(() => {
    ensureStandardListe()
      .then(async ([erste]) => {
        setListe(erste);
        await laden(erste);
      })
      .catch(fehler);
    // Speicher dauerhaft anfragen, damit Android die Daten nicht von selbst räumt.
    navigator.storage?.persist?.();
  }, []);

  /** Legt eine Aufgabe an. Bei Sprache sofort mit „Rückgängig“, weil Erkennungsfehler vorkommen. */
  const hinzufuegen = async (eingegeben: string, perSprache = false): Promise<boolean> => {
    if (!liste) return false;
    try {
      const neu = await addTask(liste.id, eingegeben);
      await laden(liste);
      if (perSprache) {
        zeigeHinweis({
          text: `„${neu.text}“ hinzugefügt`,
          rueckgaengig: async () => {
            await deleteTask(neu.id);
            await laden(liste);
            setHinweis(null);
          },
        });
      }
      window.scrollTo({ top: document.body.scrollHeight });
      return true;
    } catch (err) {
      fehler(err);
      return false;
    }
  };

  const speichern = async (e: Event) => {
    e.preventDefault();
    if (!liste || !text.trim()) return;
    // Feld sofort leeren, damit schnell weitergetippt werden kann, ohne dass Zeichen verloren gehen.
    const eingegeben = text;
    setText('');
    // Fokus bleibt im Feld, damit die Tastatur offen bleibt.
    eingabe.current?.focus();
    if (!(await hinzufuegen(eingegeben))) setText((aktuell) => aktuell || eingegeben);
  };

  const sprechen = () => {
    if (hoertZu) {
      aufnahme.current?.stoppen();
      return;
    }
    setZwischen('');
    clearTimeout(timer.current);
    setHinweis(null);
    const a = aufnehmen({
      zwischen: setZwischen,
      fertig: (t) => {
        setHoertZu(false);
        setZwischen('');
        aufnahme.current = null;
        if (t) void hinzufuegen(t, true);
        else zeigeHinweis({ text: 'Ich habe nichts verstanden.' });
      },
      fehler: (t) => {
        setHoertZu(false);
        setZwischen('');
        aufnahme.current = null;
        zeigeHinweis({ text: t }, 7000);
      },
    });
    if (!a) return;
    aufnahme.current = a;
    setHoertZu(true);
  };

  const umschalten = async (a: Aufgabe) => {
    if (!liste) return;
    try {
      await setDone(a.id, !a.done);
      await laden(liste);
    } catch (err) {
      fehler(err);
    }
  };

  const loeschen = async (a: Aufgabe) => {
    if (!liste) return;
    try {
      await deleteTask(a.id);
      await laden(liste);
      zeigeHinweis({
        text: 'Aufgabe gelöscht',
        rueckgaengig: async () => {
          await restoreTask(a);
          await laden(liste);
          setHinweis(null);
        },
      });
    } catch (err) {
      fehler(err);
    }
  };

  const erledigteLoeschen = async () => {
    if (!liste) return;
    try {
      const n = await clearDone(liste.id);
      await laden(liste);
      zeigeHinweis({ text: n === 1 ? '1 Aufgabe gelöscht' : `${n} Aufgaben gelöscht` });
    } catch (err) {
      fehler(err);
    }
  };

  const offen = aufgaben.filter((a) => !a.done);
  const erledigt = aufgaben.filter((a) => a.done);

  const zeile = (a: Aufgabe) => (
    <li key={a.id} class={a.done ? 'aufgabe erledigt' : 'aufgabe'}>
      <button
        class="haken"
        role="checkbox"
        aria-checked={a.done}
        aria-label={a.done ? `„${a.text}“ wieder öffnen` : `„${a.text}“ abhaken`}
        onClick={() => umschalten(a)}
      >
        {a.done ? '✓' : ''}
      </button>
      <span class="text">{a.text}</span>
      <button class="weg" aria-label={`„${a.text}“ löschen`} onClick={() => loeschen(a)}>
        ×
      </button>
    </li>
  );

  return (
    <>
      <header>
        <h1>{liste?.name ?? 'Bennotiert'}</h1>
      </header>
      <main>
        {liste && offen.length === 0 && erledigt.length === 0 && (
          <p class="leer">Noch nichts zu tun. Schreib unten die erste Aufgabe.</p>
        )}
        {liste && offen.length === 0 && erledigt.length > 0 && (
          <p class="leer">Alles erledigt. 🎉</p>
        )}
        <ul>{offen.map(zeile)}</ul>
        {erledigt.length > 0 && (
          <section>
            <div class="erledigt-kopf">
              <button class="aufklappen" onClick={() => setErledigteOffen(!erledigteOffen)}>
                {erledigteOffen ? '▾' : '▸'} Erledigt ({erledigt.length})
              </button>
              {erledigteOffen && (
                <button class="link" onClick={erledigteLoeschen}>
                  Erledigte löschen
                </button>
              )}
            </div>
            {erledigteOffen && <ul>{erledigt.map(zeile)}</ul>}
          </section>
        )}
      </main>
      {hinweis && (
        <div class="hinweis" role="status">
          <span>{hinweis.text}</span>
          {hinweis.rueckgaengig && (
            <button onClick={() => hinweis.rueckgaengig!().catch(fehler)}>Rückgängig</button>
          )}
        </div>
      )}
      <form class="eingabe" onSubmit={speichern}>
        <input
          ref={eingabe}
          value={text}
          onInput={(e) => setText((e.target as HTMLInputElement).value)}
          placeholder={hoertZu ? zwischen || 'Ich höre zu …' : 'Neue Aufgabe …'}
          aria-label="Neue Aufgabe"
          enterkeyhint="enter"
          autocomplete="off"
          autofocus
          maxLength={300}
          disabled={hoertZu}
        />
        {!text.trim() && spracheMoeglich() ? (
          <button
            type="button"
            class={hoertZu ? 'mikro aktiv' : 'mikro'}
            aria-label={hoertZu ? 'Aufnahme beenden' : 'Aufgabe diktieren'}
            onClick={sprechen}
          >
            {hoertZu ? '■' : '🎤'}
          </button>
        ) : (
          <button type="submit" aria-label="Hinzufügen" disabled={!text.trim()}>
            +
          </button>
        )}
      </form>
    </>
  );
}
