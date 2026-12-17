// The declarations of Paper.js that the editor completes and checks scripts
// with, as the texts of their files by their paths.
const files = import.meta.glob<string>(
  '/node_modules/paper/dist/types/**/*.d.ts',
  { query: '?raw', import: 'default', eager: true }
)

export const declarations = {
  files,
  entry: '/node_modules/paper/dist/types/index.d.ts'
}
