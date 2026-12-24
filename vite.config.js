import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';
import { createReadStream, statSync } from 'node:fs';

// Optional personal bus radio for local development only. The file lives in the
// gitignored local/ folder and is served by the dev server, never copied into dist.
const radio = new URL('./local/bus-radio.mp3', import.meta.url);
function localRadio() {
  return {
    name: 'local-radio',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/music/bus-radio.mp3', (req, res, next) => {
        let size;
        try { size = statSync(radio).size; } catch { return next(); }
        const range = /bytes=(\d*)-(\d*)/.exec(req.headers.range ?? '');
        const start = range?.[1] ? Number(range[1]) : 0;
        const end = range?.[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
        if (start >= size) { res.statusCode = 416; res.setHeader('Content-Range', `bytes */${size}`); return res.end(); }
        res.setHeader('Content-Type', 'audio/mpeg');
        res.setHeader('Accept-Ranges', 'bytes');
        res.setHeader('Content-Length', end - start + 1);
        if (range) { res.statusCode = 206; res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`); }
        if (req.method === 'HEAD') return res.end();
        createReadStream(radio, { start, end }).pipe(res);
      });
    },
  };
}

export default defineConfig({
  plugins: [tailwindcss(), localRadio()],
  esbuild: { jsx: 'automatic' },
});
