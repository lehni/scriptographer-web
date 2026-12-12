<template>
  <component
    :is="icons[name]"
    class="icon"
    :size="size"
    :stroke-width="1.75"
    :class="{ filled: name === 'play' || name === 'stop' }"
    aria-hidden="true"
  />
</template>

<script setup lang="ts">
const { name, size = 16 } = defineProps<{ name: Name; size?: number }>()
</script>

<script lang="ts">
import {
  ArrowDown,
  ArrowUp,
  BringToFront,
  Check,
  ChevronRight,
  Circle,
  Code,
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
  MousePointer2,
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
  Trash2,
  Type,
  Undo2,
  Ungroup,
  Upload,
  X,
  ZoomIn
} from 'lucide-vue-next'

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
  link: Link,
  chevron: ChevronRight,
  check: Check,
  startup: Power,
  pointer: MousePointer2,
  ellipse: Circle,
  line: Slash,
  pen: PenTool,
  console: SquareTerminal,
  panel: PanelRight
}

export type Name = keyof typeof icons
</script>

<style scoped>
.icon {
  flex: none;
}

.filled {
  fill: currentColor;
}
</style>
