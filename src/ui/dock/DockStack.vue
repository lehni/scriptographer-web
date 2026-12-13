<template>
  <section class="dock-stack">
    <header class="tabs">
      <button
        v-for="panel in panels"
        :key="panel.id"
        :class="{ active: panel.id === active, single: panels.length === 1 }"
        @pointerdown="emit('grab', panel.id, $event)"
        @click="emit('select', panel.id)"
      >
        {{ panel.title }}
      </button>
      <!-- The rest of the header moves the panel in front: -->
      <span class="grip" @pointerdown="emit('grab', active, $event)" />
      <slot name="actions" :id="active" />
      <button class="icon" title="Close" @click="emit('close', active)">
        <Icon name="close" :size="14" />
      </button>
    </header>
    <div class="body">
      <slot name="panel" :id="active" />
    </div>
  </section>
</template>

<script setup lang="ts">
import Icon from '../Icon.vue'

// The panels of a stack as tabs, with the one in front below them.
defineProps<{
  panels: { id: string; title: string }[]
  active: string
}>()

const emit = defineEmits<{
  select: [id: string]
  close: [id: string]
  grab: [id: string, event: PointerEvent]
}>()
</script>

<style scoped>
.dock-stack {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  background: var(--panel);
}

.tabs {
  height: 30px;
  padding: 0 4px;
  touch-action: none;
}

.tabs button.single {
  background: none;
}

.grip {
  flex: 1;
  align-self: stretch;
}

.body {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  overflow: auto;
}

.body > :deep(*) {
  flex: 1;
  min-height: 0;
}
</style>
