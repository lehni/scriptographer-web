<template>
  <component
    :is="icons[name]"
    class="icon"
    :size="size"
    :stroke-width="1.75"
    :class="{ filled: filled.includes(name) }"
    aria-hidden="true"
  />
</template>

<script setup lang="ts">
const { name, size = 16 } = defineProps<{ name: Name; size?: number }>()
</script>

<script lang="ts">
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  BringToFront,
  Check,
  ChevronRight,
  Circle,
  Code,
  Component,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileCode2,
  Group,
  Image,
  Import,
  Layers,
  Link,
  Lock,
  LockOpen,
  Monitor,
  Moon,
  MousePointerClick,
  PanelRight,
  PenTool,
  Play,
  Plus,
  Power,
  RectangleHorizontal,
  Redo2,
  Search,
  SendToBack,
  Slash,
  Spline,
  Square,
  SquareDashed,
  SquareTerminal,
  Sun,
  Trash2,
  Type,
  Undo2,
  Ungroup,
  Upload,
  X,
  ZoomIn
} from 'lucide-vue-next'
import { h } from 'vue'
import type { FunctionalComponent } from 'vue'
import { arrowPath } from './cursors.ts'

// The arrow of the cursors, drawn the way the other icons are:
const Arrow: FunctionalComponent<{ size?: number; strokeWidth?: number }> = ({
  size = 24,
  strokeWidth = 2
}) =>
  h(
    'svg',
    {
      'width': size,
      'height': size,
      'viewBox': '0 0 24 24',
      'fill': 'none',
      'stroke': 'currentColor',
      'stroke-width': strokeWidth,
      'stroke-linejoin': 'round'
    },
    h('path', { d: arrowPath })
  )
Arrow.props = ['size', 'strokeWidth']

// The shell's icons, by what they stand for:
const icons = {
  play: Play,
  stop: Square,
  plus: Plus,
  close: X,
  undo: Undo2,
  redo: Redo2,
  import: Import,
  export: Upload,
  download: Download,
  search: Search,
  eye: Eye,
  hidden: EyeOff,
  lock: Lock,
  unlock: LockOpen,
  code: Code,
  layer: Layers,
  path: Spline,
  shape: RectangleHorizontal,
  symbol: Component,
  group: Group,
  text: Type,
  image: Image,
  script: FileCode2,
  tool: MousePointerClick,
  zoom: ZoomIn,
  selectAll: SquareDashed,
  delete: Trash2,
  duplicate: Copy,
  ungroup: Ungroup,
  forward: ArrowUp,
  front: BringToFront,
  backward: ArrowDown,
  back: SendToBack,
  swap: ArrowLeftRight,
  link: Link,
  chevron: ChevronRight,
  check: Check,
  system: Monitor,
  light: Sun,
  dark: Moon,
  startup: Power,
  select: Arrow,
  directSelect: Arrow,
  ellipse: Circle,
  line: Slash,
  pen: PenTool,
  console: SquareTerminal,
  panel: PanelRight
}

export type Name = keyof typeof icons

const filled: Name[] = ['play', 'stop', 'select']
</script>

<style scoped>
.icon {
  flex: none;
}

.filled {
  fill: currentColor;
}
</style>
