<template>
  <nav class="focus-bar card">
    <button
      class="icon"
      title="Stop Editing Contents (⎋)"
      @click="leave(project)"
    >
      <Icon name="chevron" class="back" :size="14" />
    </button>
    <button @click="enter(project, null)">
      {{ getItemName(path[0].layer!) }}
    </button>
    <template v-for="group in path" :key="group.id">
      <Icon name="chevron" class="separator" :size="10" />
      <span v-if="group === path.at(-1)" class="current">
        {{ getItemName(group) }}
      </span>
      <button v-else @click="enter(project, group)">
        {{ getItemName(group) }}
      </button>
    </template>
  </nav>
</template>

<script setup lang="ts">
import type { Group } from 'paper/hosted'
import { enter, leave } from '../project/focus.ts'
import type { Project } from '../project/Project.ts'
import Icon from './Icon.vue'
import { getItemName } from './itemNames.ts'

// Shows which group or symbol is being edited, in `path` after those around it, and
// leads back out.
const { project, path } = defineProps<{ project: Project; path: Group[] }>()
</script>

<style scoped>
.focus-bar {
  position: absolute;
  top: 8px;
  left: 50%;
  display: flex;
  align-items: center;
  max-width: calc(100% - 16px);
  padding: 2px 10px 2px 2px;
  overflow: hidden;
  transform: translateX(-50%);
  white-space: nowrap;
}

.focus-bar button:not(.icon) {
  padding: 0 6px;
  color: var(--muted);
}

.back {
  rotate: 180deg;
}

.separator {
  color: var(--faint);
}

.current {
  padding-left: 6px;
  overflow: hidden;
  font-weight: 600;
  text-overflow: ellipsis;
}
</style>
