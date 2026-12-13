<template>
  <button class="style-chips" title="The style of new items">
    <span class="fill" :style="{ background: colors.fill.css }">
      {{ colors.fill.text }}
    </span>
    <span class="stroke" :style="{ borderColor: colors.stroke.css }">
      {{ colors.stroke.text }}
    </span>
  </button>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Color } from 'paper/hosted'
import type { Project } from '../project/Project.ts'
import { getStyle, mixed } from '../project/style.ts'
import { useProjectState } from './useProjectState.ts'

const { project } = defineProps<{ project: Project }>()

const version = useProjectState(project)
// The paints of the selection, or of new items. Where the selected items
// differ, a question mark stands for them.
const colors = computed(() => {
  version.value
  return {
    fill: show(getStyle(project, 'fillColor')),
    stroke: show(getStyle(project, 'strokeColor'))
  }
})

function show(color: Color | null | typeof mixed) {
  return color === mixed
    ? { css: 'transparent', text: '?' }
    : { css: color ? color.toCSS(true) : 'transparent', text: '' }
}
</script>

<style scoped>
.style-chips {
  position: relative;
  width: 30px;
  height: 30px;
  margin-top: auto;
  padding: 0;
}

span {
  position: absolute;
  box-sizing: border-box;
  width: 18px;
  height: 18px;
  outline: 1px solid var(--edge);
  color: var(--muted);
  font-size: 11px;
  font-weight: 600;
  line-height: 16px;
}

.fill {
  top: 1px;
  left: 1px;
}

.stroke {
  right: 1px;
  bottom: 1px;
  border: 4px solid;
  background: var(--panel);
}
</style>
