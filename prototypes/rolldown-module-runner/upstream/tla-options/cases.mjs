// Each case: files, the import the host makes (or several, started together), and what `globalThis.log` holds after it.
const wait = `await new Promise((r) => setTimeout(r, 20));`
const L = (s) => `globalThis.log.push(${s});`
export const cases = {
  'direct importer': {
    'a.js': `import { v } from './t.js'; ${L("'a ' + v")}`,
    't.js': `${L("'t start'")} ${wait} export const v = 'ready'; ${L("'t end'")}`,
  },
  'through a module': {
    'a.js': `import { v } from './m.js'; ${L("'a ' + v")}`,
    'm.js': `import { v as x } from './t.js'; export const v = x + '!'; ${L("'m'")}`,
    't.js': `${wait} export const v = 'ready';`,
  },
  'sync sibling runs during the wait': {
    'a.js': `import './t.js'; import './s.js'; ${L("'a'")}`,
    't.js': `${L("'t start'")} ${wait} ${L("'t end'")}`,
    's.js': L("'s'"),
  },
  'two async siblings overlap': {
    'a.js': `import './t.js'; import './u.js'; ${L("'a'")}`,
    't.js': `${L("'t start'")} ${wait} ${L("'t end'")}`,
    'u.js': `${L("'u start'")} await null; ${L("'u end'")}`,
  },
  'rejection: the importer does not run': {
    'a.js': `import './t.js'; ${L("'a ran'")}`,
    't.js': `${wait} throw new Error('t failed');`,
  },
  'cycle beside an async module': {
    'a.js': `import { b } from './b.js'; export const a = 'a'; export const f = () => a; ${L("'a ' + b()")}`,
    'b.js': `import { v } from './t.js'; import { f } from './a.js'; export const b = () => v + (typeof f); ${L("'b ' + v")}`,
    't.js': `${wait} export const v = 'ready';`,
  },
  'cycle through an async module': {
    'a.js': `import { v } from './t.js'; export const f = () => 'f'; ${L("'a ' + v")}`,
    't.js': `import { f } from './a.js'; ${wait} export const v = 'ready ' + typeof f; ${L("'t'")}`,
  },
  'two imports at once': {
    roots: ['a.js', 'b.js'],
    'a.js': `import { v } from './t.js'; ${L("'a ' + v")}`,
    'b.js': `import { v } from './t.js'; ${L("'b ' + v")}`,
    't.js': `${L("'t'")} ${wait} export const v = 'ready';`,
  },
  'import() inside a module': {
    'a.js': `const { v } = await import('./m.js'); ${L("'a ' + v")}`,
    'm.js': `export { v } from './t.js'; import { v } from './t.js'; ${L("'m ' + v")}`,
    't.js': `${wait} export const v = 'ready';`,
  },
  'a require() that does not run stays unrun': {
    'a.js': `import './c.cjs'; import { v } from './t.js'; ${L("'a ' + v")}`,
    'c.cjs': `if (globalThis.never) require('./r.cjs'); ${L("'c'")}`,
    'r.cjs': L("'r ran'"),
    't.js': `${wait} export const v = 'ready';`,
  },
  'require() of an async module': {
    'a.js': `import './c.cjs';`,
    'c.cjs': `try { const t = require('./t.js'); ${L("'c got ' + Object.keys(t)")} } catch (e) { ${L("'c ' + (e.code ?? e.message)")} }`,
    't.js': `${wait} export const v = 'ready';`,
  },
  'live binding': {
    'a.js': `import { n, inc } from './t.js'; ${L('n')} inc(); ${L('n')}`,
    't.js': `export let n = 1; ${wait} export function inc() { n++ } n = 5;`,
  },
}
