import { id, STRATEGIES, type Attempt, type Frame, type Puzzle, type Settings, type Store } from './types';
import { bit, PEERS } from './engine/solver';
export function newAttempt(puzzle: Puzzle, settings: Settings, sourceAttemptId?: string): Attempt {
  return { id: id(), puzzleId: puzzle.id, startedAt: new Date().toISOString(), elapsedMs: 0, mistakes: 0, strategy: 'default', settings: {...settings}, settingsChanges: [], revealed: false, replay: !!sourceAttemptId, ...(sourceAttemptId ? { sourceAttemptId } : {}), status: 'playing', values: Array(81).fill(0), notes: Array(81).fill(0), undo: [] };
}
export function markSolutionUsed(a: Attempt): Attempt {
  if (a.status !== 'playing' || a.revealed) return a;
  return { ...a, revealed: true };
}
const frame = (a: Attempt): Frame => ({ values: [...a.values], notes: [...a.notes] });
export function enter(a: Attempt, p: Puzzle, cell: number, digit: number, notesMode: boolean): Attempt {
  if (a.status !== 'playing' || cell < 0 || cell > 80 || digit < 1 || digit > 9) return a;
  if ((notesMode && a.values[cell]) || (!notesMode && a.values[cell] === digit)) return a;
  const next = structuredClone(a); next.undo.push(frame(a));
  if (notesMode) next.notes[cell] ^= bit(digit);
  else {
    next.values[cell] = digit; next.notes[cell] = 0;
    if (p.solution[cell] !== digit) next.mistakes++;
    else if (a.settings.autoRemove) {
      const related = new Set([...PEERS[cell], ...p.cages.find(c => c.cells.includes(cell))!.cells]);
      for (const i of related) next.notes[i] &= ~bit(digit);
    }
    if (next.values.every((n, i) => n === p.solution[i])) { next.status = 'completed'; next.endedAt = new Date().toISOString(); }
  }
  return next;
}
export function erase(a: Attempt, cell: number): Attempt {
  if (a.status !== 'playing' || cell < 0 || (!a.values[cell] && !a.notes[cell])) return a;
  const next = structuredClone(a); next.undo.push(frame(a)); next.values[cell] = 0; next.notes[cell] = 0; return next;
}
export function undo(a: Attempt): Attempt {
  if (a.status !== 'playing' || !a.undo.length) return a;
  const next = structuredClone(a), previous = next.undo.pop()!;
  next.values = previous.values; next.notes = previous.notes; return next;
}
export function archiveCurrent(s: Store): Store {
  if (!s.current || s.history.some(a => a.id === s.current!.id)) return s;
  const attempt = structuredClone(s.current);
  attempt.undo = [];
  if (attempt.status === 'playing') { attempt.status = 'abandoned'; attempt.endedAt = new Date().toISOString(); }
  return { ...s, history: [...s.history, attempt] };
}
export function cycleHistoryStrategy(s: Store, attemptId: string): Store {
  const attempt = s.history.find(a => a.id === attemptId);
  if (!attempt) return s;
  const strategy = STRATEGIES[(STRATEGIES.indexOf(attempt.strategy) + 1) % STRATEGIES.length];
  return {
    ...s,
    history: s.history.map(a => a.id === attemptId ? { ...a, strategy } : a),
    current: s.current?.id === attemptId && s.current.status === 'completed'
      ? { ...s.current, strategy }
      : s.current,
  };
}
export function elapsedLabel(ms: number): string {
  const seconds = Math.floor(ms / 1000), h = Math.floor(seconds / 3600), m = Math.floor(seconds / 60) % 60, s = seconds % 60;
  return `${h ? h + ':' : ''}${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
}
