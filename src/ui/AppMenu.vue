<template>
  <div class="app-menu">
    <button class="app" title="Scriptographer" @click="isOpen = !isOpen">
      <span class="mark">S</span>
      <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
        <path d="M2.5 4l2.5 2.5L7.5 4" fill="none" stroke="currentColor" />
      </svg>
    </button>
    <template v-if="isOpen">
      <div class="backdrop" @pointerdown="close" />
      <div class="menu card">
        <div
          v-for="menu in menus"
          :key="menu.title"
          class="row"
          :class="{ open: menu === shown }"
          @pointerenter="shown = menu"
          @click="shown = menu"
        >
          <span>{{ menu.title }}</span>
          <Icon name="chevron" :size="13" />
          <div v-if="menu === shown" class="commands card">
            <template v-for="(commands, index) in menu.groups" :key="index">
              <hr v-if="index" />
              <button
                v-for="command in commands"
                :key="command.label"
                :disabled="!isEnabled(command)"
                :data-history="command.isHistory || undefined"
                @click.stop="choose(command)"
              >
                <Icon :name="command.icon" :size="14" />
                <span>{{ command.label }}</span>
                <kbd v-if="command.keys">{{ command.keys }}</kbd>
              </button>
            </template>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<script lang="ts">
import { isEnabled } from './CommandPalette.vue'
import type { Command } from './CommandPalette.vue'

// A menu of the app: its commands in groups, with a line between them.
export type Menu = { title: string; groups: Command[][] }
</script>

<script setup lang="ts">
import { useEventListener } from '@vueuse/core'
import { ref, shallowRef } from 'vue'
import Icon from './Icon.vue'

const { menus } = defineProps<{ menus: Menu[] }>()

const isOpen = ref(false)
// The menu whose commands show, beside it:
const shown = shallowRef<Menu | null>(null)

function close() {
  isOpen.value = false
  shown.value = null
}

function choose(command: Command) {
  close()
  command.run()
}

// Before the app's own keys, of which Escape deselects:
useEventListener(
  window,
  'keydown',
  (event: KeyboardEvent) => {
    if (isOpen.value && event.key === 'Escape') {
      event.preventDefault()
      close()
    }
  },
  { capture: true }
)
</script>

<style scoped>
/* A menu of its own, set apart from the project's name beside it: */
.app-menu {
  position: relative;
  margin-right: 8px;
  padding-right: 6px;
  border-right: 1px solid var(--border);
}

.app {
  gap: 3px;
  height: 22px;
  padding: 0 3px 0 1px;
}

.mark {
  display: grid;
  place-items: center;
  width: 20px;
  height: 20px;
  border-radius: var(--radius);
  background: var(--accent);
  color: var(--accent-text);
  font-weight: 700;
  font-size: 11px;
}

.backdrop {
  position: fixed;
  inset: 0;
  z-index: 40;
}

.menu,
.commands {
  position: absolute;
  z-index: 41;
  display: flex;
  flex-direction: column;
  padding: 4px;
}

.menu {
  top: 26px;
  left: 0;
  width: 140px;
}

/* Beside its row, a little over the menu: */
.commands {
  top: -4px;
  left: calc(100% - 2px);
  width: 230px;
}

.row,
.commands button {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: 8px;
  height: 29px;
}

.row {
  position: relative;
  padding: 0 6px 0 10px;
  border-radius: var(--radius);
}

.row.open,
.commands button:hover:enabled {
  background: var(--selected);
}

.row > span,
.commands span {
  flex: 1;
  text-align: left;
}

hr {
  width: 100%;
  margin: 4px 0;
  border: none;
  border-top: 1px solid var(--divider);
}
</style>
