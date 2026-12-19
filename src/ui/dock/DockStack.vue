<template>
  <section class="dock-stack" :class="{ collapsed: isCollapsed }">
    <header class="tabs">
      <button
        class="icon"
        :title="isCollapsed ? 'Expand' : 'Collapse'"
        @click="emit('collapse', !isCollapsed)"
      >
        <Icon name="chevron" :size="12" :class="{ open: !isCollapsed }" />
      </button>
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
      <template v-if="!isCollapsed">
        <slot name="actions" :id="active" />
      </template>
      <button
        v-if="canClose"
        class="icon"
        title="Close"
        @click="emit('close', active)"
      >
        <Icon name="close" :size="14" />
      </button>
    </header>
    <!-- Kept while the stack folds, fading: -->
    <Transition>
      <div v-if="!isCollapsed" class="body">
        <slot name="panel" :id="active" />
      </div>
    </Transition>
  </section>
</template>

<script setup lang="ts">
import Icon from '../Icon.vue'

// The panels of a stack as tabs, with the one in front below them.
defineProps<{
  panels: { id: string; title: string }[]
  active: string
  isCollapsed?: boolean
  // Whether the panel in front can be closed, not only collapsed:
  canClose?: boolean
}>()

const emit = defineEmits<{
  select: [id: string]
  close: [id: string]
  collapse: [isCollapsed: boolean]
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
  gap: 0;
  padding: 0 4px 0 2px;
  white-space: nowrap;
  touch-action: none;
}

svg.open {
  transform: rotate(90deg);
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
  /* Only the header decides how narrow a stack can get: */
  contain: inline-size;
}

.body.v-enter-active,
.body.v-leave-active {
  transition: opacity var(--fold);
}

.body.v-enter-from,
.body.v-leave-to {
  opacity: 0;
}

.body > :deep(*) {
  flex: 1;
  min-height: 0;
}
</style>
