import { openDB, type DBSchema, type IDBPDatabase } from 'idb';

export interface Liste {
  id: string;
  name: string;
  order: number;
}

export interface Aufgabe {
  id: string;
  listId: string;
  text: string;
  done: boolean;
  order: number;
  createdAt: number;
  doneAt: number | null;
}

export interface Backup {
  app: 'bennotiert';
  version: 1;
  exportedAt: number;
  lists: Liste[];
  tasks: Aufgabe[];
}

interface Schema extends DBSchema {
  lists: { key: string; value: Liste };
  tasks: { key: string; value: Aufgabe; indexes: { byList: string } };
}

const DB_NAME = 'bennotiert';
const STANDARD_LISTE = 'Inbox';

let dbPromise: Promise<IDBPDatabase<Schema>> | null = null;

function db() {
  dbPromise ??= openDB<Schema>(DB_NAME, 1, {
    upgrade(d) {
      d.createObjectStore('lists', { keyPath: 'id' });
      d.createObjectStore('tasks', { keyPath: 'id' }).createIndex('byList', 'listId');
    },
  });
  return dbPromise;
}

/** Nur für Tests: Verbindung schließen und Datenbank löschen. */
export async function _resetForTests() {
  if (dbPromise) (await dbPromise).close();
  dbPromise = null;
  await new Promise<void>((resolve, reject) => {
    const r = indexedDB.deleteDatabase(DB_NAME);
    r.onsuccess = () => resolve();
    r.onerror = () => reject(r.error);
  });
}

const neueId = () => crypto.randomUUID();

function bereinigeText(text: string): string {
  const t = text.trim().replace(/\s+/g, ' ');
  if (!t) throw new Error('Bitte gib einen Text ein.');
  return t;
}

// ---------- Listen ----------

export async function getLists(): Promise<Liste[]> {
  const alle = await (await db()).getAll('lists');
  return alle.sort((a, b) => a.order - b.order);
}

/** Legt die Standardliste an, falls noch keine Liste existiert. */
export async function ensureStandardListe(): Promise<Liste[]> {
  const d = await db();
  const tx = d.transaction('lists', 'readwrite');
  if ((await tx.store.count()) === 0) {
    await tx.store.add({ id: neueId(), name: STANDARD_LISTE, order: 0 });
  }
  await tx.done;
  return getLists();
}

export async function addList(name: string): Promise<Liste> {
  const n = bereinigeText(name);
  const d = await db();
  const tx = d.transaction('lists', 'readwrite');
  const alle = await tx.store.getAll();
  const liste: Liste = {
    id: neueId(),
    name: n,
    order: alle.reduce((m, l) => Math.max(m, l.order), -1) + 1,
  };
  await tx.store.add(liste);
  await tx.done;
  return liste;
}

export async function renameList(id: string, name: string): Promise<void> {
  const n = bereinigeText(name);
  const d = await db();
  const tx = d.transaction('lists', 'readwrite');
  const l = await tx.store.get(id);
  if (!l) throw new Error('Die Liste gibt es nicht mehr.');
  await tx.store.put({ ...l, name: n });
  await tx.done;
}

/** Löscht die Liste samt ihren Aufgaben. Die letzte Liste kann nicht gelöscht werden. */
export async function deleteList(id: string): Promise<void> {
  const d = await db();
  const tx = d.transaction(['lists', 'tasks'], 'readwrite');
  if ((await tx.objectStore('lists').count()) <= 1) {
    throw new Error('Die letzte Liste kann nicht gelöscht werden.');
  }
  for (const key of await tx.objectStore('tasks').index('byList').getAllKeys(id)) {
    await tx.objectStore('tasks').delete(key);
  }
  await tx.objectStore('lists').delete(id);
  await tx.done;
}

export async function reorderLists(idsInReihenfolge: string[]): Promise<void> {
  const d = await db();
  const tx = d.transaction('lists', 'readwrite');
  for (const [i, id] of idsInReihenfolge.entries()) {
    const l = await tx.store.get(id);
    if (l) await tx.store.put({ ...l, order: i });
  }
  await tx.done;
}

// ---------- Aufgaben ----------

export async function getTasks(listId: string): Promise<Aufgabe[]> {
  const alle = await (await db()).getAllFromIndex('tasks', 'byList', listId);
  return alle.sort((a, b) => a.order - b.order);
}

/** Anzahl offener Aufgaben je Liste (für die Zahl auf den Listen-Chips). */
export async function offeneAnzahl(): Promise<Record<string, number>> {
  const n: Record<string, number> = {};
  for (const a of await (await db()).getAll('tasks')) {
    if (!a.done) n[a.listId] = (n[a.listId] ?? 0) + 1;
  }
  return n;
}

/** Neue Aufgabe kommt ans Ende der offenen Aufgaben (Eingabefeld sitzt unten). */
export async function addTask(listId: string, text: string): Promise<Aufgabe> {
  const t = bereinigeText(text);
  const d = await db();
  const tx = d.transaction(['lists', 'tasks'], 'readwrite');
  if (!(await tx.objectStore('lists').get(listId))) {
    throw new Error('Die Liste gibt es nicht mehr.');
  }
  const bestehende = await tx.objectStore('tasks').index('byList').getAll(listId);
  const aufgabe: Aufgabe = {
    id: neueId(),
    listId,
    text: t,
    done: false,
    order: bestehende.reduce((m, a) => Math.max(m, a.order), -1) + 1,
    createdAt: Date.now(),
    doneAt: null,
  };
  await tx.objectStore('tasks').add(aufgabe);
  await tx.done;
  return aufgabe;
}

export async function setDone(id: string, done: boolean): Promise<void> {
  const d = await db();
  const tx = d.transaction('tasks', 'readwrite');
  const a = await tx.store.get(id);
  if (!a) throw new Error('Die Aufgabe gibt es nicht mehr.');
  await tx.store.put({ ...a, done, doneAt: done ? Date.now() : null });
  await tx.done;
}

export async function updateText(id: string, text: string): Promise<void> {
  const t = bereinigeText(text);
  const d = await db();
  const tx = d.transaction('tasks', 'readwrite');
  const a = await tx.store.get(id);
  if (!a) throw new Error('Die Aufgabe gibt es nicht mehr.');
  await tx.store.put({ ...a, text: t });
  await tx.done;
}

export async function deleteTask(id: string): Promise<void> {
  await (await db()).delete('tasks', id);
}

/** Für „Rückgängig“: stellt eine gelöschte Aufgabe unverändert wieder her. */
export async function restoreTask(aufgabe: Aufgabe): Promise<void> {
  await (await db()).put('tasks', aufgabe);
}

export async function reorderTasks(listId: string, idsInReihenfolge: string[]): Promise<void> {
  const d = await db();
  const tx = d.transaction('tasks', 'readwrite');
  for (const [i, id] of idsInReihenfolge.entries()) {
    const a = await tx.store.get(id);
    if (a && a.listId === listId) await tx.store.put({ ...a, order: i });
  }
  await tx.done;
}

/** Löscht alle erledigten Aufgaben einer Liste und gibt die Anzahl zurück. */
export async function clearDone(listId: string): Promise<number> {
  const d = await db();
  const tx = d.transaction('tasks', 'readwrite');
  let n = 0;
  for (const a of await tx.store.index('byList').getAll(listId)) {
    if (a.done) {
      await tx.store.delete(a.id);
      n++;
    }
  }
  await tx.done;
  return n;
}

// ---------- Backup ----------

export async function exportAll(): Promise<Backup> {
  const d = await db();
  return {
    app: 'bennotiert',
    version: 1,
    exportedAt: Date.now(),
    lists: await d.getAll('lists'),
    tasks: await d.getAll('tasks'),
  };
}

function istListe(x: unknown): x is Liste {
  const l = x as Liste;
  return !!l && typeof l.id === 'string' && typeof l.name === 'string' && typeof l.order === 'number';
}

function istAufgabe(x: unknown): x is Aufgabe {
  const a = x as Aufgabe;
  return (
    !!a &&
    typeof a.id === 'string' &&
    typeof a.listId === 'string' &&
    typeof a.text === 'string' &&
    typeof a.done === 'boolean' &&
    typeof a.order === 'number' &&
    typeof a.createdAt === 'number' &&
    (a.doneAt === null || typeof a.doneAt === 'number')
  );
}

/** Prüft, ob `roh` eine gültige Sicherung ist, und gibt sie typisiert zurück. Schreibt nichts. */
export function pruefeSicherung(roh: unknown): Backup {
  const b = roh as Backup;
  if (
    !b ||
    b.app !== 'bennotiert' ||
    b.version !== 1 ||
    !Array.isArray(b.lists) ||
    !Array.isArray(b.tasks) ||
    !b.lists.every(istListe) ||
    !b.tasks.every(istAufgabe) ||
    b.lists.length === 0
  ) {
    throw new Error('Das ist keine gültige Bennotiert-Sicherung.');
  }
  const listIds = new Set(b.lists.map((l) => l.id));
  if (!b.tasks.every((a) => listIds.has(a.listId))) {
    throw new Error('Die Sicherung ist beschädigt (Aufgaben ohne Liste).');
  }
  return b;
}

/** Ersetzt ALLE Daten durch den Inhalt der Sicherung. Prüft vorher alles, schreibt dann in einer Transaktion. */
export async function importAll(roh: unknown): Promise<{ lists: number; tasks: number }> {
  const b = pruefeSicherung(roh);
  const d = await db();
  const tx = d.transaction(['lists', 'tasks'], 'readwrite');
  await tx.objectStore('lists').clear();
  await tx.objectStore('tasks').clear();
  for (const l of b.lists) await tx.objectStore('lists').put(l);
  for (const a of b.tasks) await tx.objectStore('tasks').put(a);
  await tx.done;
  return { lists: b.lists.length, tasks: b.tasks.length };
}
