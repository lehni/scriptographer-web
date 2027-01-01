// Whether keys typed at `target` belong to a field, not to the shell:
export function isEditing(target: EventTarget | null) {
  return !!(target as Element | null)?.closest?.(
    'input, textarea, select, [contenteditable]'
  )
}

const isMac = navigator.platform.startsWith('Mac')

// Whether the press opens the context menu, as the main button does on a Mac
// with Control:
export function isMenuPress({ button, ctrlKey }: PointerEvent) {
  return button === 2 || isMac && button === 0 && ctrlKey
}

export function getText(event: Event) {
  return (event.target as HTMLInputElement).value
}

// Saves `blob` as a file named `name`, through the browser's downloads:
export function downloadFile(blob: Blob, name: string) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = name
  link.click()
  URL.revokeObjectURL(link.href)
}
