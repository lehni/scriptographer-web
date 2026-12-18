// The shell's own cursors, by the names that tools ask for them with
// `tool.cursor`.

// An arrow in a square of 24, with its tip at (4, 2):
export const arrowPath = 'M4 2v17.5l4.6-4.1 3 6.6 2.9-1.3-3-6.5h6.2z'

// A pen's nib with its tip at (3, 3), and the slit and hole in it:
const penPath = 'M3 3l10.5 3.2 3.3 7.3-3.3 3.3-7.3-3.3z'
const penSlit = 'M4.5 4.5l5 5m1.6.6a1 1 0 1 0 0 .01'

// What the pen shows at its side for what a press does:
const badges = {
  'pen': '',
  'pen-add': 'M15.5 20h7M19 16.5v7',
  'pen-remove': 'M15.5 20h7',
  'pen-close': 'M16.2 20a2.8 2.8 0 1 0 5.6 0a2.8 2.8 0 1 0-5.6 0',
  'pen-continue': 'M16 23l6-6'
}

// A quarter turn with an arrow at each end, around the top left corner of
// what it turns, which it points at with (10, 10):
const turnPath = 'M5 16a11 11 0 0 1 11-11M12.5 2l3.5 3-3.5 3M2 12.5l3 3.5 3-3.5'

const cursors: Record<string, string> = {
  'default': getCursorImage(getShape(arrowPath, 'black', 'white'), [4, 2]),
  'direct-select': getCursorImage(
    getShape(arrowPath, 'white', 'black'),
    [4, 2]
  ),
  // The same around the other corners, clockwise:
  ...Object.fromEntries(
    ['nw', 'ne', 'se', 'sw'].map((corner, index) => [
      `rotate-${corner}`,
      getCursorImage(
        `<g transform="rotate(${index * 90} 12 12)">${
          getLine(turnPath, 'white', 3.5) + getLine(turnPath, 'black', 1.5)
        }</g>`,
        [index % 3 ? 14 : 10, index < 2 ? 10 : 14]
      )
    ])
  ),
  ...Object.fromEntries(
    Object.entries(badges).map(([name, badge]) => [
      name,
      getCursorImage(
        `${getShape(penPath, 'black', 'white')}${getLine(penSlit, 'white', 1)}${
          badge && getLine(badge, 'white', 3.5) + getLine(badge, 'black', 1.5)
        }`,
        [3, 3]
      )
    ])
  )
}

// The cursor as CSS takes it: the shell's own, one that CSS knows by that
// name, or the black arrow for none and for a name that neither knows.
export function getCursor(name: string | null): string {
  return (
    cursors[name ?? 'default'] ??
    (CSS.supports('cursor', name!) ? name! : cursors.default)
  )
}

function getShape(path: string, fill: string, stroke: string) {
  return `<path d="${path}" fill="${fill}" stroke="${
    stroke
  }" stroke-width="1.5" stroke-linejoin="round"/>`
}

function getLine(path: string, stroke: string, width: number) {
  return `<path d="${path}" fill="none" stroke="${stroke}" stroke-width="${
    width
  }" stroke-linecap="round"/>`
}

// The picture of a cursor drawn in a square of 24, shown a little smaller,
// with the point that it points at.
function getCursorImage(content: string, [x, y]: [number, number]) {
  const size = 20
  const scale = size / 24
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${
    size
  }" height="${size}" viewBox="0 0 24 24">${content}</svg>`
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${
    Math.round(x * scale)
  } ${Math.round(y * scale)}, default`
}
