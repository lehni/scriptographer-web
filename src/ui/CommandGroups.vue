<template>
  <div class="commands">
    <template v-for="(commands, index) in groups" :key="index">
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
</template>

<script setup lang="ts">
import { isEnabled } from './CommandPalette.vue'
import type { Command } from './CommandPalette.vue'
import Icon from './Icon.vue'

// The commands of a menu in groups, with a line between them.
const { groups } = defineProps<{ groups: Command[][] }>()

// A command was chosen, and is about to run:
const emit = defineEmits<{ choose: [] }>()

function choose(command: Command) {
  emit('choose')
  command.run()
}
</script>

<style scoped>
.commands {
  display: flex;
  flex-direction: column;
  width: 222px;
}

button {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: 8px;
  height: 29px;
}

button:hover:enabled,
button:focus-visible {
  background: var(--selected);
}

/* What is focused shows as hovered: */
button:focus-visible {
  outline: none;
}

span {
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
