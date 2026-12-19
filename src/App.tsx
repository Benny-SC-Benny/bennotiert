import { useEffect, useRef, useState } from 'preact/hooks';
import { aufnehmen, spracheMoeglich, type Aufnahme } from './sprache';
import { ausweichen, verschiebe, zielIndex } from './sortieren';
import {
  addList, addTask, clearDone, deleteList, deleteTask, ensureStandardListe, getLists, getTasks,
  exportAll, importAll, offeneAnzahl, renameList, reorderLists, reorderTasks, restoreTask, setDone, updateText,
  type Aufgabe, type Backup, type Liste,
} from './db';
import { anzahl, leseSicherung, sicherungsDateiname, vorTagen } from './sicherung';

const MERKER = 'bennotiert.letzteListe';
const SICHERUNG = 'bennotiert.letzteSicherung';
interface InstallEreignis extends Event {
  prompt: () => Promise<void>;
}
type Dialog = { art: 'neu' | 'umbenennen' | 'menue' | 'daten' | 'import' } | null;

type Hinweis = { text: string; rueckgaengig?: () => Promise<void> };

/** Markiert beim Öffnen den ganzen Text. Feste Funktion, damit es nicht bei jedem Tastendruck passiert. */
const markieren = (el: HTMLInputElement | null) => el?.select();

export function App() {
  const [listen, setListen] = useState<Liste[]>([]);
  const [zaehler, setZaehler] = useState<Record<string, number>>({});
  const [dialog, setDialog] = useState<Dialog>(null);
  const [name, setName] = useState('');
  const [loeschenFrage, setLoeschenFrage] = useState(false);
  const [liste, setListe] = useState<Liste | null>(null);
  const listeRef = useRef<Liste | null>(null);
  listeRef.current = liste;
  const aufgabenRef = useRef<Aufgabe[]>([]);
  const dateiwahl = useRef<HTMLInputElement>(null);
  const [bearbeite, setBearbeite] = useState<{ id: string; text: string } | null>(null);
  const bearbeitetFertig = useRef(false);
  const [vorschau, setVorschau] = useState<{ backup: Backup; name: string } | null>(null);
  const [installEreignis, setInstallEreignis] = useState<InstallEreignis | null>(null);
  const [geschuetzt, setGeschuetzt] = useState<boolean | null>(null);
  const [letzteSicherung, setLetzteSicherung] = useState<number | null>(() => {
    const t = Number(localStorage.getItem(SICHERUNG));
    return t > 0 ? t : null;
  });
  const [aufgaben, setAufgaben] = useState<Aufgabe[]>([]);
  const [text, setText] = useState('');
  const [hinweis, setHinweis] = useState<Hinweis | null>(null);
  const [erledigteOffen, setErledigteOffen] = useState(false);
  const [hoertZu, setHoertZu] = useState(false);
  const [zwischen, setZwischen] = useState('');
  const aufnahme = useRef<Aufnahme | null>(null);
  const eingabe = useRef<HTMLInputElement>(null);
  const timer = useRef<number | undefined>(undefined);

  const laden = async (l: Liste) => {
    const [a, z] = await Promise.all([getTasks(l.id), offeneAnzahl()]);
    setAufgaben(a);
    setZaehler(z);
  };

  const waehleListe = async (l: Liste) => {
    setListe(l);
    listeRef.current = l;
    setErledigteOffen(false);
    try {
      localStorage.setItem(MERKER, l.id);
      await laden(l);
    } catch (err) {
      fehler(err);
    }
    eingabe.current?.focus();
  };

  const zeigeHinweis = (h: Hinweis, ms = 5000) => {
    clearTimeout(timer.current);
    setHinweis(h);
    timer.current = window.setTimeout(() => setHinweis(null), ms);
  };

  const fehler = (e: unknown) =>
    zeigeHinweis({ text: e instanceof Error ? e.message : 'Das hat nicht geklappt.' });

  useEffect(() => {
    ensureStandardListe()
      .then(async (alle) => {
        setListen(alle);
        const merker = localStorage.getItem(MERKER);
        const start = alle.find((l) => l.id === merker) ?? alle[0];
        setListe(start);
        await laden(start);
      })
      .catch(fehler);
    // Speicher dauerhaft anfragen, damit Android die Daten nicht von selbst räumt.
    navigator.storage?.persist?.().then(setGeschuetzt, () => {});
    const vorInstall = (e: Event) => {
      e.preventDefault();
      setInstallEreignis(e as InstallEreignis);
    };
    const nachInstall = () => setInstallEreignis(null);
    addEventListener('beforeinstallprompt', vorInstall);
    addEventListener('appinstalled', nachInstall);
    return () => {
      removeEventListener('beforeinstallprompt', vorInstall);
      removeEventListener('appinstalled', nachInstall);
    };
  }, []);

  /** Legt eine Aufgabe an. Bei Sprache sofort mit „Rückgängig“, weil Erkennungsfehler vorkommen. */
  const hinzufuegen = async (eingegeben: string, perSprache = false): Promise<boolean> => {
    const liste = listeRef.current;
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

  const bearbeitenStart = (a: Aufgabe) => {
    bearbeitetFertig.current = false;
    setBearbeite({ id: a.id, text: a.text });
  };

  /** Übernimmt die Änderung (speichern=true) oder verwirft sie. Läuft nur einmal je Bearbeitung. */
  const bearbeitenEnde = async (a: Aufgabe, speichern: boolean) => {
    if (bearbeitetFertig.current) return;
    bearbeitetFertig.current = true;
    const neu = bearbeite?.text.trim().replace(/\s+/g, ' ') ?? '';
    setBearbeite(null);
    if (!speichern || !neu || neu === a.text || !listeRef.current) return;
    try {
      await updateText(a.id, neu);
      await laden(listeRef.current);
    } catch (err) {
      fehler(err);
    }
  };

  const sicherungSpeichern = async () => {
    try {
      const blob = new Blob([JSON.stringify(await exportAll(), null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = sicherungsDateiname(new Date());
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      const jetzt = Date.now();
      localStorage.setItem(SICHERUNG, String(jetzt));
      setLetzteSicherung(jetzt);
      zeigeHinweis({ text: 'Sicherung gespeichert. Du findest sie im Ordner „Downloads“.' }, 7000);
    } catch (err) {
      fehler(err);
    }
  };

  const dateiGewaehlt = async (e: Event) => {
    const feld = e.currentTarget as HTMLInputElement;
    const datei = feld.files?.[0];
    feld.value = '';
    if (!datei) return;
    try {
      const backup = leseSicherung(await datei.text(), datei.size);
      setVorschau({ backup, name: datei.name });
      setDialog({ art: 'import' });
    } catch (err) {
      fehler(err);
    }
  };

  const sicherungEinspielen = async () => {
    if (!vorschau) return;
    try {
      const n = await importAll(vorschau.backup);
      const alle = await getLists();
      setListen(alle);
      setVorschau(null);
      dialogSchliessen();
      await waehleListe(alle[0]);
      zeigeHinweis({ text: `Sicherung geladen: ${anzahl(n.lists, 'Liste', 'Listen')}, ${anzahl(n.tasks, 'Aufgabe', 'Aufgaben')}.` }, 7000);
    } catch (err) {
      fehler(err);
    }
  };

  const installieren = async () => {
    if (!installEreignis) return;
    await installEreignis.prompt();
    setInstallEreignis(null);
  };

  const dialogSchliessen = () => {
    setDialog(null);
    setLoeschenFrage(false);
    setName('');
    eingabe.current?.focus();
  };

  const listeSpeichern = async (e: Event) => {
    e.preventDefault();
    if (!liste || !dialog) return;
    try {
      if (dialog.art === 'neu') {
        const neu = await addList(name);
        setListen(await getLists());
        dialogSchliessen();
        await waehleListe(neu);
      } else {
        await renameList(liste.id, name);
        const alle = await getLists();
        setListen(alle);
        setListe(alle.find((l) => l.id === liste.id) ?? liste);
        dialogSchliessen();
      }
    } catch (err) {
      fehler(err);
    }
  };

  const listeLoeschen = async () => {
    if (!liste) return;
    try {
      await deleteList(liste.id);
      const alle = await getLists();
      setListen(alle);
      dialogSchliessen();
      await waehleListe(alle[0]);
      zeigeHinweis({ text: `Liste „${liste.name}“ gelöscht` });
    } catch (err) {
      fehler(err);
    }
  };

  aufgabenRef.current = aufgaben;
  const offen = aufgaben.filter((a) => !a.done);
  const erledigt = aufgaben.filter((a) => a.done);

  /** Speichert eine neue Reihenfolge der offenen Aufgaben (Erledigte behalten ihre). */
  const reihenfolgeSpeichern = async (neueOffen: Aufgabe[]) => {
    const l = listeRef.current;
    if (!l) return;
    const erledigte = aufgabenRef.current.filter((a) => a.done);
    setAufgaben([...neueOffen, ...erledigte]);
    try {
      await reorderTasks(l.id, [...neueOffen, ...erledigte].map((a) => a.id));
    } catch (err) {
      fehler(err);
      await laden(l);
    }
  };

  const mitPfeilen = (e: KeyboardEvent, i: number) => {
    const richtung = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
    const aktuell = aufgabenRef.current.filter((a) => !a.done);
    if (!richtung || i + richtung < 0 || i + richtung >= aktuell.length) return;
    e.preventDefault();
    void reihenfolgeSpeichern(verschiebe(aktuell, i, i + richtung));
  };

  /** Ziehen am Griff: Zeile folgt dem Finger, die anderen weichen aus, beim Loslassen wird gespeichert. */
  const ziehenStart = (e: PointerEvent, index: number) => {
    const griff = e.currentTarget as HTMLElement;
    const li = griff.closest('li') as HTMLElement;
    const items = Array.from(li.parentElement!.children) as HTMLElement[];
    if (items.length < 2) return;
    e.preventDefault();
    griff.setPointerCapture(e.pointerId);

    const scroll0 = window.scrollY;
    const mitten = items.map((el) => {
      const r = el.getBoundingClientRect();
      return r.top + scroll0 + r.height / 2;
    });
    const schritt = li.offsetHeight + parseFloat(getComputedStyle(li).marginBottom);
    const startY = e.clientY + scroll0;
    let clientY = e.clientY;
    let ziel = index;
    let raf = 0;

    li.classList.add('zieht');
    document.body.classList.add('zieht-aktiv');
    navigator.vibrate?.(10);

    const aktualisieren = () => {
      const dy = clientY + window.scrollY - startY;
      li.style.transform = `translateY(${dy}px)`;
      ziel = zielIndex(mitten, index, mitten[index] + dy);
      items.forEach((el, i) => {
        if (i === index) return;
        const a = ausweichen(i, index, ziel);
        el.style.transform = a ? `translateY(${a * schritt}px)` : '';
      });
    };

    // Am oberen und unteren Rand automatisch scrollen (unten liegt die feste Eingabeleiste).
    const scrollSchleife = () => {
      const v = clientY < 130 ? -12 : clientY > window.innerHeight - 190 ? 12 : 0;
      if (v) {
        window.scrollBy(0, v);
        aktualisieren();
      }
      raf = requestAnimationFrame(scrollSchleife);
    };
    raf = requestAnimationFrame(scrollSchleife);

    const bewegt = (ev: PointerEvent) => {
      clientY = ev.clientY;
      aktualisieren();
    };
    const ende = (ev: PointerEvent) => {
      cancelAnimationFrame(raf);
      griff.removeEventListener('pointermove', bewegt);
      griff.removeEventListener('pointerup', ende);
      griff.removeEventListener('pointercancel', ende);
      document.body.classList.remove('zieht-aktiv');
      // Ohne Animation zurücksetzen, sonst springen die Zeilen sichtbar zurück.
      items.forEach((el) => {
        el.style.transition = 'none';
        el.style.transform = '';
      });
      li.classList.remove('zieht');
      requestAnimationFrame(() => items.forEach((el) => (el.style.transition = '')));
      if (ev.type === 'pointerup' && ziel !== index) {
        const aktuell = aufgabenRef.current.filter((a) => !a.done);
        void reihenfolgeSpeichern(verschiebe(aktuell, index, ziel));
      }
    };
    griff.addEventListener('pointermove', bewegt);
    griff.addEventListener('pointerup', ende);
    griff.addEventListener('pointercancel', ende);
  };

  const listeVerschieben = async (richtung: -1 | 1) => {
    if (!liste) return;
    const i = listen.findIndex((l) => l.id === liste.id);
    if (i < 0 || i + richtung < 0 || i + richtung >= listen.length) return;
    try {
      await reorderLists(verschiebe(listen, i, i + richtung).map((l) => l.id));
      setListen(await getLists());
    } catch (err) {
      fehler(err);
    }
  };

  const zeile = (a: Aufgabe, index: number) => (
    <li key={a.id} class={a.done ? 'aufgabe erledigt' : 'aufgabe'}>
      {!a.done && offen.length > 1 && (
        <button
          class="griff"
          aria-label={`„${a.text}“ verschieben (ziehen oder Pfeiltasten)`}
          onPointerDown={(e) => ziehenStart(e, index)}
          onKeyDown={(e) => mitPfeilen(e, index)}
          onContextMenu={(e) => e.preventDefault()}
        >
          ⠿
        </button>
      )}
      <button
        class="haken"
        role="checkbox"
        aria-checked={a.done}
        aria-label={a.done ? `„${a.text}“ wieder öffnen` : `„${a.text}“ abhaken`}
        onClick={() => umschalten(a)}
      >
        {a.done ? '✓' : ''}
      </button>
      {bearbeite?.id === a.id ? (
        <input
          class="text-feld"
          value={bearbeite.text}
          maxLength={300}
          aria-label="Aufgabe bearbeiten"
          enterkeyhint="done"
          autofocus
          ref={markieren}
          onInput={(e) => setBearbeite({ id: a.id, text: (e.target as HTMLInputElement).value })}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void bearbeitenEnde(a, true);
            } else if (e.key === 'Escape') {
              void bearbeitenEnde(a, false);
            }
          }}
          onBlur={() => void bearbeitenEnde(a, true)}
        />
      ) : (
        <button class="text" aria-label={`„${a.text}“ bearbeiten`} onClick={() => bearbeitenStart(a)}>
          {a.text}
        </button>
      )}
      <button class="weg" aria-label={`„${a.text}“ löschen`} onClick={() => loeschen(a)}>
        ×
      </button>
    </li>
  );

  return (
    <>
      <header>
        <h1>{liste?.name ?? 'Bennotiert'}</h1>
        {liste && (
          <button class="menue" aria-label="Listen-Menü" onClick={() => setDialog({ art: 'menue' })}>
            ⋯
          </button>
        )}
      </header>
      <main>
        {liste && offen.length === 0 && erledigt.length === 0 && (
          <p class="leer">Noch nichts zu tun. Schreib unten die erste Aufgabe.</p>
        )}
        {liste && offen.length === 0 && erledigt.length > 0 && (
          <p class="leer">Alles erledigt. 🎉</p>
        )}
        <ul>{offen.map((a, i) => zeile(a, i))}</ul>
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
            {erledigteOffen && <ul>{erledigt.map((a, i) => zeile(a, i))}</ul>}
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
      <div class="unten">
        <nav class="chips" aria-label="Listen">
          {listen.map((l) => (
            <button
              key={l.id}
              class={l.id === liste?.id ? 'chip aktiv' : 'chip'}
              aria-pressed={l.id === liste?.id}
              onClick={() => l.id !== liste?.id && waehleListe(l)}
            >
              {l.name}
              {zaehler[l.id] ? <span class="zahl">{zaehler[l.id]}</span> : null}
            </button>
          ))}
          <button
            class="chip neu"
            aria-label="Neue Liste"
            onClick={() => {
              setName('');
              setDialog({ art: 'neu' });
            }}
          >
            +
          </button>
        </nav>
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
      </div>
      <input
        ref={dateiwahl}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={dateiGewaehlt}
      />
      {dialog && liste && (
        <div class="schleier" onClick={dialogSchliessen}>
          <div class="blatt" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            {dialog.art === 'menue' ? (
              <>
                <h2>{liste.name}</h2>
                <button
                  class="zeile"
                  onClick={() => {
                    setName(liste.name);
                    setDialog({ art: 'umbenennen' });
                  }}
                >
                  Liste umbenennen
                </button>
                {listen.length > 1 &&
                  (loeschenFrage ? (
                    <div class="warnung">
                      <p>
                        „{liste.name}“
                        {aufgaben.length === 0
                          ? ''
                          : aufgaben.length === 1
                            ? ' mit der einen Aufgabe'
                            : ` mit allen ${aufgaben.length} Aufgaben`}{' '}
                        löschen? Das lässt sich nicht rückgängig machen.
                      </p>
                      <button class="gefahr" onClick={listeLoeschen}>
                        Ja, endgültig löschen
                      </button>
                    </div>
                  ) : (
                    <button class="zeile rot" onClick={() => setLoeschenFrage(true)}>
                      Liste löschen
                    </button>
                  ))}
                {listen.findIndex((l) => l.id === liste.id) > 0 && (
                  <button class="zeile" onClick={() => listeVerschieben(-1)}>
                    Liste nach links schieben
                  </button>
                )}
                {listen.findIndex((l) => l.id === liste.id) < listen.length - 1 && (
                  <button class="zeile" onClick={() => listeVerschieben(1)}>
                    Liste nach rechts schieben
                  </button>
                )}
                <button class="zeile" onClick={() => setDialog({ art: 'daten' })}>
                  Sicherung und App
                </button>
                <button class="zeile" onClick={dialogSchliessen}>
                  Schließen
                </button>
              </>
            ) : dialog.art === 'daten' ? (
              <>
                <h2>Sicherung und App</h2>
                <p class="info">
                  Deine Aufgaben liegen nur auf diesem Handy. Speichere regelmäßig eine Sicherung,
                  damit nichts verloren geht, wenn du die Browserdaten löschst oder das Handy
                  wechselst.
                </p>
                <p class="info">
                  Letzte Sicherung: <strong>{vorTagen(letzteSicherung)}</strong>
                  {geschuetzt === false && (
                    <>
                      <br />
                      Android könnte den Speicher bei Platzmangel räumen. Installiere die App, das
                      schützt ihn meist.
                    </>
                  )}
                </p>
                <button class="zeile" onClick={sicherungSpeichern}>
                  Sicherung speichern (Datei)
                </button>
                <button class="zeile" onClick={() => dateiwahl.current?.click()}>
                  Sicherung laden (Datei)
                </button>
                {installEreignis && (
                  <button class="zeile" onClick={installieren}>
                    App auf dem Startbildschirm installieren
                  </button>
                )}
                <button class="zeile" onClick={dialogSchliessen}>
                  Schließen
                </button>
              </>
            ) : dialog.art === 'import' && vorschau ? (
              <>
                <h2>Sicherung laden?</h2>
                <div class="warnung">
                  <p>
                    „{vorschau.name}“ enthält {anzahl(vorschau.backup.lists.length, 'Liste', 'Listen')} und{' '}
                    {anzahl(vorschau.backup.tasks.length, 'Aufgabe', 'Aufgaben')}. Alles, was jetzt in der App steht, wird
                    dadurch <strong>ersetzt</strong>.
                  </p>
                  <button class="gefahr" onClick={sicherungEinspielen}>
                    Ja, jetzt ersetzen
                  </button>
                </div>
                <button
                  class="zeile"
                  onClick={() => {
                    setVorschau(null);
                    dialogSchliessen();
                  }}
                >
                  Abbrechen
                </button>
              </>
            ) : (
              <form onSubmit={listeSpeichern}>
                <h2>{dialog.art === 'neu' ? 'Neue Liste' : 'Liste umbenennen'}</h2>
                <input
                  value={name}
                  onInput={(e) => setName((e.target as HTMLInputElement).value)}
                  placeholder="Name der Liste"
                  aria-label="Name der Liste"
                  maxLength={40}
                  autofocus
                />
                <div class="knoepfe">
                  <button type="button" class="zeile" onClick={dialogSchliessen}>
                    Abbrechen
                  </button>
                  <button type="submit" class="haupt" disabled={!name.trim()}>
                    Speichern
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
