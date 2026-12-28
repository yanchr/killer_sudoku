export type Strategy = 'default' | 'marking' | 'mixed';
export const STRATEGIES: Strategy[] = ['default', 'marking', 'mixed'];
export const STRATEGY_LABEL: Record<Strategy, string> = { default: 'Default', marking: 'Marking first', mixed: 'Mixed' };
export interface Settings { autoRemove: boolean; highlight: boolean }
export const DEFAULT_SETTINGS: Settings = { autoRemove: true, highlight: true };
export interface Cage { cells: number[]; sum: number }
export interface Difficulty { score: number; advanced: number; techniques: Record<string, number>; trace: { technique: string; changes: number }[] }
export interface Puzzle { id: string; seed: number; version: number; cages: Cage[]; solution: number[]; difficulty: Difficulty }
export interface Frame { values: number[]; notes: number[] }
export interface Attempt extends Frame {
  id: string; puzzleId: string; startedAt: string; endedAt?: string; elapsedMs: number;
  mistakes: number; strategy: Strategy; settings: Settings;
  settingsChanges: { atMs: number; settings: Settings }[];
  revealed: boolean; replay: boolean; sourceAttemptId?: string;
  status: 'playing' | 'completed' | 'abandoned'; undo: Frame[];
}
export interface Snapshot { id: string; savedAt: string; attempt: Attempt }
export interface Store {
  version: 1; revision: number; puzzles: Puzzle[]; current: Attempt | null;
  history: Attempt[]; snapshots: Snapshot[]; settings: Settings; used: string[];
}
export function id(): string {
  const source = globalThis.crypto;
  if (typeof source?.randomUUID === 'function') return source.randomUUID();

  // LAN HTTP pages expose getRandomValues, but not the secure-context-only randomUUID.
  if (typeof source?.getRandomValues !== 'function') {
    throw new Error('This browser cannot create game IDs. Try an updated browser.');
  }
  const bytes = source.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
export const freshStore = (): Store => ({ version: 1, revision: 0, puzzles: [], current: null, history: [], snapshots: [], settings: { ...DEFAULT_SETTINGS }, used: [] });
