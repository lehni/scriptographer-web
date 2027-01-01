<template>
  <section class="dock-stack" :class="{ collapsed: isCollapsed }">
    <header class="tabs">
      <button
        v-for="panel in panels"
        :key="panel.id"
        class="tab"
        :class="{ active: panel.id === active, mark: panel.id === mark }"
        :data-panel="panel.id"
        @pointerdown="emit('grab', panel.id, $event)"
        @click="emit('select', panel.id)"
      >
        {{ panel.title }}
      </button>
      <!-- The rest of the header moves the whole stack: -->
      <span
        class="grip"
        :class="{ mark: mark === null }"
        @pointerdown="emit('grab', null, $event)"
      />
      <button
        class="icon"
        :title="isCollapsed ? 'Expand' : 'Collapse'"
        @click="emit('collapse', !isCollapsed)"
      >
        <Icon name="chevron" :size="12" :class="{ open: !isCollapsed }" />
      </button>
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
        <div class="content">
          <slot name="panel" :id="active" />
        </div>
        <div class="actions">
          <slot name="actions" :id="active" />
        </div>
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
  // The tab before which a dragged one would go, or `null` after the last:
  mark?: string | null
}>()

const emit = defineEmits<{
  select: [id: string]
  close: [id: string]
  collapse: [isCollapsed: boolean]
  grab: [id: string | null, event: PointerEvent]
}>()
</script>

<style scoped>
.dock-stack {
  position: relative;
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  background: var(--panel);
}

.tabs {
  white-space: nowrap;
  touch-action: none;
}

svg.open {
  transform: rotate(90deg);
}

.grip {
  flex: 1;
  align-self: stretch;
  /* To hold on to, also in a full header: */
  min-width: 16px;
}

.mark {
  box-shadow: inset 2px 0 var(--accent);
}

.body {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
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

.content {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  overflow: auto;
}

.content > :deep(*) {
  flex: 1;
  min-height: 0;
}

.actions {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: flex-end;
}

.actions:empty {
  display: none;
}
</style>
