/// <reference lib="webworker" />
import { parseBackup } from './storage';
self.onmessage = async (event: MessageEvent<string>) => {
  try {
    const store = await parseBackup(event.data, progress => self.postMessage({ progress }));
    self.postMessage({ store });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : 'Could not validate this backup.' });
  }
};
