// Fresh client per "test file": registerClient + compileEntry, like Vitest's isolate:true.
// Usage: node bench.mjs <rolldownPkgDir> [files=150] [ownModules=5] [sharedModules=10] [rounds=3]
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { pathToFileURL } from 'node:url';
const [pkg, FILES = 150, OWN = 5, SHARED = 10, ROUNDS = 3, BIG = 0] = process.argv.slice(2).map((x, i) => (i ? +x : x));
const { dev } = await import(pathToFileURL(path.join(pkg, 'dist/experimental-index.mjs')).href);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mrbench-'));
const w = (n, c) => { fs.mkdirSync(path.dirname(path.join(dir, n)), { recursive: true }); fs.writeFileSync(path.join(dir, n), c); };
const body = (i) => `export function f${i}(x) { const o = { a: x, b: [1,2,3].map(v => v * x) }; return JSON.stringify(o) + ${i}; }\nexport const k${i} = { name: 'm${i}', items: Array.from({ length: 10 }, (_, j) => j * ${i}) };\nexport class C${i} { constructor(v) { this.v = v; } get double() { return this.v * 2; } }\n`;
for (let s = 0; s < SHARED; s++) w(`shared/s${s}.js`, `${s ? `import { f${s - 1} } from './s${s - 1}.js';\nexport const g${s} = () => f${s - 1}(1);\n` : ''}${body(s)}`);
w('setup.js', `import { f${SHARED - 1} } from './shared/s${SHARED - 1}.js';\nexport const setup = f${SHARED - 1};\n`);
for (let t = 0; t < FILES; t++) {
  for (let o = 0; o < OWN; o++) w(`t${t}/o${o}.js`, `${o ? `import { f${o - 1} } from './o${o - 1}.js';\n` : `import { f${SHARED - 1} } from '../shared/s${SHARED - 1}.js';\n`}${body(o)}`);
  w(`t${t}.test.js`, `import { f${OWN - 1} } from './t${t}/o${OWN - 1}.js';\nexport default f${OWN - 1};\n`);
}
const entries = ['setup.js', ...Array.from({ length: FILES }, (_, t) => `t${t}.test.js`)];
for (let b = 0; b < BIG; b++) w(`big/b${b}.js`, `${b % 10 ? `import { f${b - 1} } from './b${b - 1}.js';\n` : ''}${body(b)}`);
w('entry.js', entries.map((e) => `import('./${e}');`).join('\n') + '\n' + Array.from({ length: BIG }, (_, b) => `import './big/b${b}.js';`).join('\n'));
const engine = await dev(
  { input: path.join(dir, 'entry.js'), cwd: dir, platform: 'node', experimental: { devMode: { lazy: true, moduleRunner: true } } },
  { dir: path.join(dir, 'dist'), sourcemap: true },
  { watch: { skipWrite: true } },
);
await engine.run();
const proxy = (e) => `${path.join(dir, e)}?rolldown-lazy=1`;
let cid = 0;
async function file(e) {
  const c = `c${cid++}`;
  const t0 = performance.now();
  await engine.registerClient(c);
  const t1 = performance.now();
  const a = await engine.compileEntry(proxy('setup.js'), c);
  await engine.notifyPayloadDelivered(a.filename);
  const t2 = performance.now();
  const b = await engine.compileEntry(proxy(e), c);
  await engine.notifyPayloadDelivered(b.filename);
  const t3 = performance.now();
  await engine.removeClient(c);
  return [t1 - t0, t2 - t1, t3 - t2, a.code.length + b.code.length];
}
const avg = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
const out = [];
for (let r = 0; r < ROUNDS; r++) {
  const res = [];
  for (let t = 0; t < FILES; t++) res.push(await file(`t${t}.test.js`));
  const row = { round: r, register: avg(res.map((x) => x[0])), setup: avg(res.map((x) => x[1])), test: avg(res.map((x) => x[2])), bytes: avg(res.map((x) => x[3])) };
  out.push(row);
  console.log(JSON.stringify(Object.fromEntries(Object.entries(row).map(([k, v]) => [k, +v.toFixed(3)]))));
}
await engine.close();
fs.rmSync(dir, { recursive: true, force: true });
