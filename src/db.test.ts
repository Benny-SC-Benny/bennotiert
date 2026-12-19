import { beforeEach, describe, expect, it } from 'vitest';
import {
  _resetForTests, addList, addTask, clearDone, deleteList, deleteTask, ensureStandardListe,
  exportAll, getLists, getTasks, importAll, renameList, reorderLists, reorderTasks,
  restoreTask, setDone, updateText, offeneAnzahl,
} from './db';

beforeEach(async () => {
  await _resetForTests();
});

describe('Listen', () => {
  it('legt beim ersten Start die Inbox an, aber nur einmal', async () => {
    expect((await ensureStandardListe()).map((l) => l.name)).toEqual(['Inbox']);
    expect(await ensureStandardListe()).toHaveLength(1);
  });

  it('fügt Listen in Reihenfolge hinzu und benennt um', async () => {
    await ensureStandardListe();
    const l = await addList('  Einkauf ');
    await renameList(l.id, 'Wocheneinkauf');
    expect((await getLists()).map((x) => x.name)).toEqual(['Inbox', 'Wocheneinkauf']);
  });

  it('lehnt leere Namen ab', async () => {
    await expect(addList('   ')).rejects.toThrow('Bitte gib einen Text ein.');
  });

  it('sortiert Listen um', async () => {
    const [inbox] = await ensureStandardListe();
    const b = await addList('B');
    await reorderLists([b.id, inbox.id]);
    expect((await getLists()).map((x) => x.name)).toEqual(['B', 'Inbox']);
  });

  it('löscht eine Liste samt Aufgaben, aber nie die letzte', async () => {
    const [inbox] = await ensureStandardListe();
    const b = await addList('B');
    await addTask(b.id, 'weg damit');
    await addTask(inbox.id, 'bleibt');
    await deleteList(b.id);
    expect(await getTasks(b.id)).toEqual([]);
    expect(await getTasks(inbox.id)).toHaveLength(1);
    await expect(deleteList(inbox.id)).rejects.toThrow('letzte Liste');
  });
});

describe('Aufgaben', () => {
  it('legt Aufgaben ans Ende und bereinigt den Text', async () => {
    const [l] = await ensureStandardListe();
    await addTask(l.id, 'Milch   kaufen ');
    await addTask(l.id, 'Anruf');
    expect((await getTasks(l.id)).map((a) => a.text)).toEqual(['Milch kaufen', 'Anruf']);
  });

  it('lehnt leere Aufgaben und unbekannte Listen ab', async () => {
    const [l] = await ensureStandardListe();
    await expect(addTask(l.id, '  ')).rejects.toThrow();
    await expect(addTask('gibt-es-nicht', 'x')).rejects.toThrow('Liste');
  });

  it('hakt ab und wieder auf', async () => {
    const [l] = await ensureStandardListe();
    const a = await addTask(l.id, 'x');
    await setDone(a.id, true);
    let [t] = await getTasks(l.id);
    expect(t.done).toBe(true);
    expect(t.doneAt).not.toBeNull();
    await setDone(a.id, false);
    [t] = await getTasks(l.id);
    expect(t.done).toBe(false);
    expect(t.doneAt).toBeNull();
  });

  it('ändert Text und sortiert um', async () => {
    const [l] = await ensureStandardListe();
    const a = await addTask(l.id, 'a');
    const b = await addTask(l.id, 'b');
    await updateText(a.id, 'a2');
    await reorderTasks(l.id, [b.id, a.id]);
    expect((await getTasks(l.id)).map((t) => t.text)).toEqual(['b', 'a2']);
  });

  it('löscht und stellt unverändert wieder her (Rückgängig)', async () => {
    const [l] = await ensureStandardListe();
    const a = await addTask(l.id, 'a');
    await addTask(l.id, 'b');
    await deleteTask(a.id);
    expect(await getTasks(l.id)).toHaveLength(1);
    await restoreTask(a);
    expect((await getTasks(l.id)).map((t) => t.text)).toEqual(['a', 'b']);
  });

  it('löscht nur erledigte Aufgaben der eigenen Liste', async () => {
    const [l] = await ensureStandardListe();
    const l2 = await addList('B');
    const a = await addTask(l.id, 'a');
    await addTask(l.id, 'b');
    const c = await addTask(l2.id, 'c');
    await setDone(a.id, true);
    await setDone(c.id, true);
    expect(await clearDone(l.id)).toBe(1);
    expect((await getTasks(l.id)).map((t) => t.text)).toEqual(['b']);
    expect(await getTasks(l2.id)).toHaveLength(1);
  });
});

describe('Zähler', () => {
  it('zählt offene Aufgaben je Liste', async () => {
    const [l] = await ensureStandardListe();
    const l2 = await addList('B');
    const a = await addTask(l.id, 'a');
    await addTask(l.id, 'b');
    await addTask(l2.id, 'c');
    await setDone(a.id, true);
    expect(await offeneAnzahl()).toEqual({ [l.id]: 1, [l2.id]: 1 });
  });
});

describe('Backup', () => {
  it('exportiert und importiert alles', async () => {
    const [l] = await ensureStandardListe();
    await addTask(l.id, 'a');
    const backup = await exportAll();
    await _resetForTests();
    expect(await importAll(JSON.parse(JSON.stringify(backup)))).toEqual({ lists: 1, tasks: 1 });
    expect((await getTasks(l.id)).map((t) => t.text)).toEqual(['a']);
  });

  it('weist ungültige Dateien ab und lässt die Daten unberührt', async () => {
    const [l] = await ensureStandardListe();
    await addTask(l.id, 'a');
    await expect(importAll({ foo: 1 })).rejects.toThrow('gültige');
    await expect(importAll(null)).rejects.toThrow('gültige');
    const kaputt = await exportAll();
    kaputt.tasks[0].listId = 'fremd';
    await expect(importAll(kaputt)).rejects.toThrow('beschädigt');
    expect(await getTasks(l.id)).toHaveLength(1);
  });
});
