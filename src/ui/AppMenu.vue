<template>
  <div class="app-menu">
    <button class="mark" title="Scriptographer" @click="isOpen = !isOpen">
      S
    </button>
    <template v-if="isOpen">
      <div class="backdrop" @pointerdown="isOpen = false" />
      <div class="menu card">
        <template v-for="(commands, index) in groups" :key="index">
          <hr v-if="index" />
          <button
            v-for="command in commands"
            :key="command.label"
            @click="choose(command)"
          >
            <Icon :name="command.icon" :size="14" />
            <span>{{ command.label }}</span>
            <kbd v-if="command.keys">{{ command.keys }}</kbd>
          </button>
        </template>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import type { Command } from './CommandPalette.vue'
import Icon from './Icon.vue'

// The app's commands in groups, with a line between them:
const { groups } = defineProps<{ groups: Command[][] }>()

const isOpen = ref(false)

function choose(command: Command) {
  isOpen.value = false
  command.run()
}
</script>

<style scoped>
.app-menu {
  position: relative;
}

.mark {
  width: 20px;
  height: 20px;
  padding: 0;
  border-radius: var(--radius);
  background: var(--accent);
  color: var(--accent-text);
  font-weight: 700;
  font-size: 11px;
}

.mark:hover:not(:disabled) {
  background: var(--accent);
  filter: brightness(1.08);
}

.backdrop {
  position: fixed;
  inset: 0;
  z-index: 40;
}

.menu {
  position: absolute;
  top: 26px;
  left: 0;
  z-index: 41;
  display: flex;
  flex-direction: column;
  width: 220px;
  padding: 4px;
}

.menu button {
  justify-content: flex-start;
  gap: 8px;
  height: 29px;
}

.menu button:hover {
  background: var(--selected);
}

.menu span {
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
