/// <reference lib="webworker" />
import { generateCandidate } from './engine/generator';
self.onmessage = (e: MessageEvent<{ seed: number }>) => {
  const puzzle = generateCandidate(e.data.seed);
  self.postMessage({ puzzle, seed: e.data.seed });
};
