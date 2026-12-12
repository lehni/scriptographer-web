<template>
  <svg
    class="icon"
    viewBox="0 0 16 16"
    :width="size"
    :height="size"
    fill="none"
    stroke="currentColor"
    stroke-width="1.3"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    v-html="icons[name]"
  />
</template>

<script setup lang="ts">
const { name, size = 16 } = defineProps<{ name: Name; size?: number }>()
</script>

<script lang="ts">
// The shell's few icons, drawn on a 16 grid:
const icons = {
  play: '<path d="M5 3.5v9l7.5-4.5z" fill="currentColor" stroke="none"/>',
  stop: '<rect x="4" y="4" width="8" height="8" rx="1.5" fill="currentColor" stroke="none"/>',
  plus: '<path d="M8 3v10M3 8h10"/>',
  close: '<path d="M4 4l8 8M12 4l-8 8"/>',
  undo: '<path d="M5.5 4L3 6.5 5.5 9"/><path d="M3 6.5h6.5a3.5 3.5 0 010 7H7"/>',
  redo: '<path d="M10.5 4L13 6.5 10.5 9"/><path d="M13 6.5H6.5a3.5 3.5 0 000 7H9"/>',
  import:
    '<path d="M8 2.5v7.5M5 7l3 3 3-3"/><path d="M3 11v1.5a1 1 0 001 1h8a1 1 0 001-1V11"/>',
  export:
    '<path d="M8 10V2.5M5 5.5l3-3 3 3"/><path d="M3 11v1.5a1 1 0 001 1h8a1 1 0 001-1V11"/>',
  search: '<circle cx="7" cy="7" r="4"/><path d="M10 10l3 3"/>',
  eye: '<path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z"/><circle cx="8" cy="8" r="2"/>',
  hidden:
    '<path d="M2 2l12 12M6.5 4a6.5 6.5 0 011.5-.5c4 0 6.5 4.5 6.5 4.5a12 12 0 01-1.6 2.2M10 11.9a5.5 5.5 0 01-2 .6C4 12.5 1.5 8 1.5 8a12 12 0 012.4-2.9"/>',
  lock: '<rect x="3.5" y="7" width="9" height="6.5" rx="1.5"/><path d="M5.5 7V5a2.5 2.5 0 015 0v2"/>',
  unlock:
    '<rect x="3.5" y="7" width="9" height="6.5" rx="1.5"/><path d="M5.5 7V5a2.5 2.5 0 014.9-.7"/>',
  code: '<path d="M5.5 4.5L2 8l3.5 3.5M10.5 4.5L14 8l-3.5 3.5"/>',
  layer: '<path d="M8 2l6 3.2-6 3.2-6-3.2z"/><path d="M2 8.4l6 3.2 6-3.2"/>',
  path: '<path d="M3 12c2-6 8-2 10-8"/><circle cx="3" cy="12" r="1.2" fill="currentColor"/><circle cx="13" cy="4" r="1.2" fill="currentColor"/>',
  shape: '<rect x="3" y="3" width="10" height="10" rx="2"/>',
  group:
    '<rect x="2.5" y="2.5" width="11" height="11" rx="2" stroke-dasharray="2 2"/>',
  text: '<path d="M4 4h8M8 4v9"/>',
  image:
    '<rect x="2.5" y="3" width="11" height="10" rx="1.5"/><path d="M2.5 11l3.5-3.5 3 3 2-2 2.5 2.5"/>',
  script: '<path d="M4 2.5h5.5L12.5 5.5v8H4z"/><path d="M9.5 2.5v3h3"/>',
  tool: '<path d="M3 13l4.5-4.5M8.5 2.5l5 5-3 1-3-3z"/><path d="M7.5 5.5l3 3"/>',
  zoom: '<circle cx="7" cy="7" r="4"/><path d="M10 10l3 3M5.5 7h3"/>'
}

export type Name = keyof typeof icons
</script>

<style scoped>
.icon {
  flex: none;
}
</style>
