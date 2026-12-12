// Copies Scriptographer Core's bundles from a checkout into vendor/, with the
// commit they come from: `pnpm core ../scriptographer-core`.
import { execFileSync } from 'node:child_process'
import { copyFileSync, writeFileSync } from 'node:fs'
import { basename, resolve } from 'node:path'

const [folder] = process.argv.slice(2)
if (!folder) {
  throw new Error('Usage: pnpm core <scriptographer-core folder>')
}
const core = resolve(folder)
const vendor = resolve(import.meta.dirname, '../vendor')
for (const file of [
  'dist/scriptographer.js',
  'dist/scriptographer-web.js',
  'vendor/acorn.js',
  'vendor/LICENSE-acorn.txt'
]) {
  copyFileSync(resolve(core, file), resolve(vendor, basename(file)))
}
const commit = execFileSync('git', ['rev-parse', 'HEAD'], {
  cwd: core,
  encoding: 'utf8'
})
writeFileSync(resolve(vendor, 'COMMIT'), commit)
console.log(`Copied Scriptographer Core at ${commit.trim()}`)
