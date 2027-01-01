import type { Color, Gradient } from 'paper/hosted'

const checkerboard =
  'repeating-conic-gradient(var(--control) 0 25%, white 0 50%) 0 0 / 6px 6px'

// The CSS background that shows a color or gradient, over a checkerboard where
// it is transparent:
export function getBackground(paint: Color | Gradient) {
  const gradient = 'stops' in paint ? paint : paint.gradient
  if (gradient) {
    const stops = gradient.stops
      .map(({ color, offset }) =>
        offset != null
          ? `${color.toCss()} ${Math.round(offset * 100)}%`
          : color.toCss()
      )
      .join(', ')
    return gradient.radial
      ? `radial-gradient(circle, ${stops}), ${checkerboard}`
      : `linear-gradient(90deg, ${stops}), ${checkerboard}`
  } else {
    const css = (paint as Color).toCss()
    return `linear-gradient(${css}, ${css}), ${checkerboard}`
  }
}

// Returns typed digits as a color, or null if they aren't any.
export function parseHex(text: string) {
  const [, digits] = text.trim().match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i) ?? []
  return digits ? `#${digits}` : null
}
