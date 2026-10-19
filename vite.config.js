import { defineConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';

// Dev-only helper used by tools/render.html: POST a data URL to /__save?path=img/x.webp
// and it is written under public/. Paths are restricted to a safe whitelist.
const savePlugin = {
  name: 'dev-save',
  apply: 'serve',
  configureServer(server) {
    server.middlewares.use('/__save', (req, res) => {
      const rel = new URL(req.url, 'http://x').searchParams.get('path') || '';
      if (!/^[a-z0-9][a-z0-9/_.-]*\.(webp|jpg|png)$/i.test(rel) || rel.includes('..')) { res.statusCode = 400; res.end('bad path'); return; }
      let body = '';
      req.on('data', (c) => { body += c; });
      req.on('end', () => {
        const out = path.resolve('public', rel);
        fs.mkdirSync(path.dirname(out), { recursive: true });
        fs.writeFileSync(out, Buffer.from(body.replace(/^data:image\/\w+;base64,/, ''), 'base64'));
        res.end('ok');
      });
    });
    // Raw video recordings (binary body) go to media-raw/ and are transcoded by tools/encode.sh.
    server.middlewares.use('/__raw', (req, res) => {
      const name = new URL(req.url, 'http://x').searchParams.get('name') || '';
      // either a whole recording (hero.webm) or one frame of a frame-by-frame render (hero/0042.jpg)
      if (!/^[a-z0-9-]+(\.webm|\/\d{4}\.jpg)$/.test(name)) { res.statusCode = 400; res.end('bad name'); return; }
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        const out = path.resolve('media-raw', name);
        fs.mkdirSync(path.dirname(out), { recursive: true });
        fs.writeFileSync(out, Buffer.concat(chunks));
        res.end('ok');
      });
    });
  },
};

export default defineConfig({
  plugins: [savePlugin],
  server: {
    watch: { ignored: ['**/public/img/**', '**/public/video/**', '**/media-raw/**', '**/public/apple-touch-icon.png', '**/content/**', '**/build/**', '**/.wrangler/**'] },
    proxy: { '/api': 'http://127.0.0.1:8787' }, // wrangler dev (tools/dev.mjs)
  },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      input: { main: path.resolve('index.html') },
      output: {
        manualChunks: { three: ['three'], echarts: ['echarts'] },
      },
    },
  },
});
