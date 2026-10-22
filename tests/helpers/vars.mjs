// The [vars] of wrangler.toml: what the deployed Worker sees. Tests that need the real configuration
// (the model list lives only there) read it from here.
import { readFileSync } from 'node:fs';

const toml = readFileSync('wrangler.toml', 'utf8');
const section = toml.split(/^\[vars\]\s*$/m)[1]?.split(/^\[/m)[0] ?? '';
export const VARS = Object.fromEntries([...section.matchAll(/^([A-Z_]+)\s*=\s*"([^"]*)"/gm)].map((m) => [m[1], m[2]]));
// run_worker_first: the paths the Worker serves itself.
export const WORKER_FIRST = JSON.parse(toml.match(/^run_worker_first\s*=\s*(\[.*\])\s*$/m)?.[1] ?? '[]');
