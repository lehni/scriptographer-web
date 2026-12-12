<template>
  <button class="style-chips" title="The style of new items">
    <span class="fill" :style="{ background: colors.fill }" />
    <span class="stroke" :style="{ borderColor: colors.stroke }" />
  </button>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Color } from 'paper/hosted'
import type { Project } from '../project/Project.ts'
import { useProjectState } from './useProjectState.ts'

const { project } = defineProps<{ project: Project }>()

const version = useProjectState(project)
// The paints of the style of new items, which follows the selection's:
const colors = computed(() => {
  version.value
  const { fillColor, strokeColor } = project.currentStyle
  return { fill: getCSS(fillColor), stroke: getCSS(strokeColor) }
})

function getCSS(color: Color | null) {
  return color ? color.toCSS(true) : 'transparent'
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
