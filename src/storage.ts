import { openDB } from 'idb';
import { freshStore, STRATEGIES, type Attempt, type Puzzle, type Settings, type Store } from './types';
import { validatePuzzle, countSolutions, solveLogical } from './engine/solver';
const db = () => openDB('killer-sudoku', 1, { upgrade(db) { db.createObjectStore('state'); } });
export class ConflictError extends Error { constructor() { super('This game changed in another tab. Reload this tab to continue safely.'); } }
export async function loadStore(): Promise<Store> {
  const database = await db(); try { return await database.get('state', 'root') ?? freshStore(); } finally { database.close(); }
}
export async function saveStore(s: Store, expectedRevision: number): Promise<Store> {
  const database = await db();
  try {
    const tx = database.transaction('state', 'readwrite');
    const old: Store | undefined = await tx.store.get('root');
    if ((old?.revision ?? 0) !== expectedRevision) { tx.abort(); await tx.done.catch(()=>{}); throw new ConflictError(); }
    const next = { ...s, revision: expectedRevision + 1 };
    await tx.store.put(next, 'root'); await tx.done; return next;
  } finally { database.close(); }
}
function invariant(condition: unknown, message: string): asserts condition { if (!condition) throw new Error(`Invalid backup: ${message}`); }
const record = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v);
const validId = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 160;
const number = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const date = (v: unknown) => typeof v === 'string' && Number.isFinite(Date.parse(v));
const validSettings = (v: unknown): v is Settings => record(v) && typeof v.autoRemove === 'boolean' && typeof v.highlight === 'boolean';
function checkFrame(a: any) {
  invariant(Array.isArray(a.values) && a.values.length === 81 && a.values.every((n: unknown) => Number.isInteger(n) && Number(n) >= 0 && Number(n) <= 9), 'invalid board values');
  invariant(Array.isArray(a.notes) && a.notes.length === 81 && a.notes.every((n: unknown) => Number.isInteger(n) && Number(n) >= 0 && Number(n) <= 511), 'invalid pencil notes');
}
function checkAttempt(a: unknown, puzzles: Map<string, Puzzle>): asserts a is Attempt {
  invariant(record(a) && validId(a.id) && puzzles.has(a.puzzleId), 'attempt or puzzle reference is missing');
  checkFrame(a);
  invariant(date(a.startedAt) && (a.endedAt === undefined || date(a.endedAt)) && number(a.elapsedMs) && Number.isSafeInteger(a.mistakes) && a.mistakes >= 0, 'invalid attempt timing or mistakes');
  invariant(STRATEGIES.includes(a.strategy) && validSettings(a.settings) && typeof a.revealed === 'boolean' && typeof a.replay === 'boolean' && ['playing','completed','abandoned'].includes(a.status), 'invalid attempt settings');
  invariant(a.sourceAttemptId === undefined || validId(a.sourceAttemptId), 'invalid replay reference');
  invariant(Array.isArray(a.undo) && a.undo.length <= 20000 && Array.isArray(a.settingsChanges) && a.settingsChanges.length <= 10000, 'invalid undo or settings log');
  a.undo.forEach((f: unknown) => { invariant(record(f), 'invalid undo entry'); checkFrame(f); });
  a.settingsChanges.forEach((c: unknown) => invariant(record(c) && number(c.atMs) && c.atMs <= a.elapsedMs && validSettings(c.settings), 'invalid settings change'));
  if (a.status === 'completed') invariant(a.values.every((n: number, i: number) => n === puzzles.get(a.puzzleId)!.solution[i]), 'completed board does not match its solution');
}
export async function parseBackup(text: string, onProgress?: (message: string) => void): Promise<Store> {
  invariant(text.length <= 25_000_000, 'file exceeds 25 MB');
  let raw: any; try { raw = JSON.parse(text); } catch { throw new Error('This file is not valid JSON.'); }
  invariant(record(raw) && raw.app === 'killer-sudoku' && raw.schemaVersion === 1 && record(raw.data), 'unsupported file or schema version');
  const data = raw.data;
  invariant(data.version === 1 && Array.isArray(data.puzzles) && data.puzzles.length <= 1000 && Array.isArray(data.history) && data.history.length <= 10000 && Array.isArray(data.snapshots) && data.snapshots.length <= 5000 && validSettings(data.settings) && Array.isArray(data.used), 'invalid collections');
  const puzzles = new Map<string, Puzzle>();
  for (let index = 0; index < data.puzzles.length; index++) {
    const p = data.puzzles[index];
    invariant(record(p) && validId(p.id) && !puzzles.has(p.id) && Number.isSafeInteger(p.seed) && p.version === 1 && Array.isArray(p.cages) && p.cages.length <= 41 && Array.isArray(p.solution), 'invalid or duplicate puzzle');
    invariant(p.cages.every((c: any) => record(c) && Array.isArray(c.cells) && Number.isInteger(c.sum)), 'invalid cage');
    invariant(validatePuzzle(p.cages, p.solution), 'puzzle fails cage or Sudoku rules');
    onProgress?.(`Checking puzzle ${index + 1} of ${data.puzzles.length}…`);
    await new Promise(resolve => setTimeout(resolve, 0));
    const proof = countSolutions(p.cages, { limit: 1_000_000, ms: 1500 });
    invariant(!proof.interrupted && proof.count === 1 && proof.solution?.every((n,i)=>n===p.solution[i]), 'puzzle uniqueness could not be verified');
    const logical = solveLogical(p.cages);
    invariant(logical.solved && logical.difficulty.advanced >= 2 && logical.difficulty.score >= 100, 'puzzle fails the expert logic check');
    puzzles.set(p.id, { ...p, difficulty: logical.difficulty } as Puzzle);
  }
  const ids = new Set<string>();
  for (const a of data.history) { checkAttempt(a, puzzles); invariant(a.status !== 'playing' && !ids.has(a.id), 'duplicate or unfinished history record'); ids.add(a.id); }
  const snapshots = new Set<string>();
  for (const snap of data.snapshots) { invariant(record(snap) && validId(snap.id) && !snapshots.has(snap.id) && date(snap.savedAt), 'invalid snapshot'); checkAttempt(snap.attempt, puzzles); snapshots.add(snap.id); }
  if (data.current !== null) { checkAttempt(data.current, puzzles); invariant(data.current.status !== 'abandoned', 'current attempt was abandoned'); }
  invariant(data.used.every((v: unknown) => typeof v === 'string' && puzzles.has(v)), 'invalid used puzzle reference');
  return { ...data, puzzles: [...puzzles.values()], revision: 0 } as Store;
}
export function exportBackup(s: Store): string { return JSON.stringify({ app: 'killer-sudoku', schemaVersion: 1, exportedAt: new Date().toISOString(), data: s }, null, 2); }
const canonical = (v: unknown): string => {
  if (Array.isArray(v)) return '['+v.map(canonical).join(',')+']';
  if (record(v)) return '{'+Object.keys(v).filter(k=>v[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';
  return JSON.stringify(v);
};
export function mergeBackup(local: Store, imported: Store, applySettings: boolean): { store: Store; added: number; conflicts: number } {
  let added = 0, conflicts = 0;
  const blocked = new Set<string>();
  const puzzles = [...local.puzzles];
  for (const p of imported.puzzles) {
    const existing = puzzles.find(x => x.id === p.id);
    if (!existing) { puzzles.push(p); added++; }
    else if (canonical(existing.cages) !== canonical(p.cages) || canonical(existing.solution) !== canonical(p.solution)) { conflicts++; blocked.add(p.id); }
  }
  function merge<T extends { id: string }>(a: T[], b: T[], puzzleId: (t: T) => string): T[] {
    const result = [...a];
    for (const item of b) {
      if (blocked.has(puzzleId(item))) { conflicts++; continue; }
      const existing = result.find(x => x.id === item.id);
      if (!existing) { result.push(structuredClone(item)); added++; }
      else if (canonical(existing) !== canonical(item)) conflicts++;
    } return result;
  }
  const history = merge(local.history, imported.history, a=>a.puzzleId);
  const snapshots = merge(local.snapshots, imported.snapshots, a=>a.attempt.puzzleId);
  let current = local.current;
  if (!current && imported.current && !blocked.has(imported.current.puzzleId)) { current = structuredClone(imported.current); added++; }
  else if (current && imported.current && canonical(current) !== canonical(imported.current)) conflicts++;
  return { store: { ...local, puzzles, history, snapshots, current, settings: applySettings ? {...imported.settings} : local.settings, used: [...new Set([...local.used, ...imported.used.filter(id=>!blocked.has(id))])] }, added, conflicts };
}
