// Local development: Vite (front end) + wrangler dev (Worker + local D1), stopped together.
// Extra arguments go to Vite, e.g. `npm run dev -- --port 5173`. Load data first with `npm run db:local`.
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';

mkdirSync('dist', { recursive: true }); // wrangler expects the assets directory to exist
const procs = [
  // LOCAL_DEV: the AI endpoint accepts this Vite page (another port) as its own; never set when deployed.
  spawn('npx', ['wrangler', 'dev', '--port', '8787', '--ip', '127.0.0.1', '--show-interactive-dev-session=false', '--var', 'LOCAL_DEV:1'], { stdio: ['ignore', 'inherit', 'inherit'], env: { ...process.env, CI: '1' } }),
  spawn('npx', ['vite', ...process.argv.slice(2)], { stdio: 'inherit' }),
];
const stop = (code) => { for (const p of procs) p.kill(); process.exit(code ?? 0); };
for (const p of procs) p.on('exit', (code) => stop(code));
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
