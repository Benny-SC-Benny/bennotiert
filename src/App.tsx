import { useEffect, useRef, useState } from 'preact/hooks';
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

  const speichern = async (e: Event) => {
    e.preventDefault();
    if (!liste || !text.trim()) return;
    // Feld sofort leeren, damit schnell weitergetippt werden kann, ohne dass Zeichen verloren gehen.
    const eingegeben = text;
    setText('');
    try {
      await addTask(liste.id, eingegeben);
      await laden(liste);
      // Fokus bleibt im Feld, damit die Tastatur offen bleibt.
      eingabe.current?.focus();
      window.scrollTo({ top: document.body.scrollHeight });
    } catch (err) {
      setText((aktuell) => aktuell || eingegeben);
      fehler(err);
    }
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
          placeholder="Neue Aufgabe …"
          aria-label="Neue Aufgabe"
          enterkeyhint="enter"
          autocomplete="off"
          autofocus
          maxLength={300}
        />
        <button type="submit" aria-label="Hinzufügen" disabled={!text.trim()}>
          +
        </button>
      </form>
    </>
  );
}
