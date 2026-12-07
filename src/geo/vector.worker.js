import { streamChunks } from './vector.js';

self.onmessage = async ({ data: { loaded, focus } }) => {
  try {
    await streamChunks(new AbortController().signal,
      chunk => self.postMessage({ chunk }),
      progress => self.postMessage({ progress }),
      new Set(loaded), focus);
    self.postMessage({ done: true });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
