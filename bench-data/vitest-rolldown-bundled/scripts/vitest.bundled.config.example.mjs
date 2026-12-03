import { bundled } from '/home/user/w/scripts/bundled-config.mjs'
import base from './vite.config.ts'
export default bundled(base, import.meta.dirname)
