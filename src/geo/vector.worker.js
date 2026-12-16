import { streamChunks } from './vector.js';
import { decodeChunk, loadRecord } from './dataset.js';
import { loadTiles } from './tiles.js';

let controller;
self.onmessage = async ({ data: { loaded, focus, version, tiles, generation } }) => {
  controller?.abort();
  controller = new AbortController();
  const {signal} = controller;
  const send = data => { if (!signal.aborted) self.postMessage({...data,generation}); };
  try {
    if (!version) {
      await streamChunks(signal, chunk => send({chunk}), progress => send({progress}),new Set(loaded),focus);
    } else {
      const pending = tiles.filter(tile => !loaded.includes(tile.id));
      let complete = tiles.length - pending.length, failures = 0;
      const progress = () => send({progress:{complete,failures,total:tiles.length}});
      progress();
      await loadTiles(pending, 3, async tile => {
        try {
          const raw = await loadRecord(version,tile.id.replaceAll('/','-'),signal);
          if (!signal.aborted) send({chunk:decodeChunk(raw,tile)});
        } catch (error) {
          if (!signal.aborted) { failures++; console.warn(tile.id,error); }
        }
        complete++;
        progress();
      },signal);
    }
    send({done:true});
  } catch (error) {
    send({error:error.message});
  }
};
