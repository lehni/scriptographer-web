import path from 'node:path'

// Paper.js is the released package. `PAPER_JS` takes it from the sources of a
// checkout instead, as its own tests do, for changes that aren't released yet:
// PAPER_JS=../../Paper.js/wt-hosted-draw pnpm test
const directory = process.env.PAPER_JS

export function getPaperAlias() {
  return directory
    ? ['hosted', 'legacy', 'node', 'paperscript']
        .map(name => ({
          find: new RegExp(`^paper/${name}$`),
          replacement: path.resolve(directory, `src/${name}/index.ts`)
        }))
        .concat(
          {
            find: /^paper\/renderers\/(.*)$/,
            replacement: path.resolve(directory, 'src/renderers/$1.ts')
          },
          {
            find: /^paper$/,
            replacement: path.resolve(directory, 'src/index.ts')
          }
        )
    : []
}
