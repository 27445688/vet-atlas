// The iOS app's front end: app/index.html → dist-app/ (Capacitor's webDir). The website's build
// (vite.config.js) is untouched. In development (npm run app:dev, port 5180) the app reads the local
// Worker (npm run dev, port 8787) and the site's public/ folder; a build reads the live site and gets
// its own copy of the images (no videos).
import { defineConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve('.');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const copyAppAssets = {
  name: 'copy-app-assets',
  apply: 'build',
  closeBundle() {
    fs.cpSync(path.join(root, 'public/img'), path.join(root, 'dist-app/img'), { recursive: true });
    fs.copyFileSync(path.join(root, 'public/apple-touch-icon.png'), path.join(root, 'dist-app/apple-touch-icon.png'));
  },
};

export default defineConfig(({ command }) => ({
  root: path.join(root, 'app'),
  publicDir: command === 'serve' ? path.join(root, 'public') : false,
  plugins: [copyAppAssets],
  define: {
    __API_BASE__: JSON.stringify(process.env.VA_API_BASE ?? (command === 'serve' ? 'http://127.0.0.1:8787' : 'https://vet.amoroneself.com')),
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  server: { port: 5180, strictPort: true, fs: { allow: [root] } },
  build: {
    outDir: path.join(root, 'dist-app'),
    emptyOutDir: true,
    target: 'es2020',
    chunkSizeWarningLimit: 1200,
    rollupOptions: { output: { manualChunks: { three: ['three'], echarts: ['echarts'] } } },
  },
}));
